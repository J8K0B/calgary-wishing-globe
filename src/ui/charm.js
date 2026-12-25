import { h, s, ja, uid } from './dom.js';
import { icon } from './icons.js';
import './charm.css';

// The charm code as an omamori (お守り), the small brocade pouch one buys at a shrine and never opens.
// Three words in it bring the visitor's globe back on another device.

/** The pouch, drawn in code. With `words` they stand on its label; without, the label says 御守, as real ones do. */
export function omamori({ width = 76, words = null, hanging = false } = {}) {
  const id = uid('weave'),
    body = 'M22 58 L34 46 Q55 43 76 46 L88 58 Q90 104 88 150 Q55 155 22 150 Q20 104 22 58 Z',
    top = hanging ? 0 : 22;
  const cordPath = `M55 58 C52 49 34 47 28 38 C24 29 36 24 44 33 C50 40 54 44 55 46 C56 44 60 40 66 33 C74 24 86 29 82 38 C76 47 58 49 55 58 M53 42 C51 34 ${hanging ? '53 20 53 -30' : '49 27 55 22'} M57 42 C59 34 ${hanging ? '57 20 57 -30' : '61 27 55 22'}`;
  const cloud = (x, y, k) =>
    s('path', {
      class: 'leaf',
      d: `M${x} ${y}q${3 * k} ${-6 * k} ${7 * k} ${-2 * k}q${5 * k} ${-5 * k} ${7 * k} ${1 * k}q${6 * k} ${-1 * k} ${4 * k} ${4 * k}q${-9 * k} ${2 * k} ${-18 * k} ${-3 * k}z`,
    });
  return s(
    'svg',
    {
      class: 'omamori',
      viewBox: `14 ${top} 82 ${160 - top}`,
      width,
      height: (width * (160 - top)) / 82,
      'aria-hidden': 'true',
      focusable: 'false',
    },
    s(
      'defs',
      {},
      s(
        'pattern',
        { id, width: 14, height: 7, patternUnits: 'userSpaceOnUse' }, // seigaiha, woven in gold
        [
          [7, 7],
          [0, 3.5],
          [14, 3.5],
          [0, 10.5],
          [14, 10.5],
        ]
          .flatMap(([x, y]) => [6.4, 4.3, 2.2].map((r) => s('circle', { cx: x, cy: y, r, class: 'cloth' })))
          .concat(
            [
              [0, 3.5],
              [14, 3.5],
              [7, 7],
              [0, 10.5],
              [14, 10.5],
            ].flatMap(([x, y]) =>
              [6.4, 4.3, 2.2].map((r) =>
                s('path', { class: 'thread', 'stroke-width': 0.42, opacity: 0.75, d: `M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0` }),
              ),
            ),
          ),
      ),
    ),
    s('path', { d: body, class: 'cloth' }),
    s('path', { d: body, fill: `url(#${id})`, opacity: 0.85 }),
    s('path', { d: 'M22 58 L34 46 Q55 43 76 46 L88 58 Q55 62 22 58 Z', class: 'fold' }),
    s('path', { d: 'M80 60 Q83 104 80 150 L88 150 Q90 104 88 58 Z', class: 'fold' }),
    s('path', {
      d: 'M25.5 60 L35 50 Q55 47 75 50 L84.500 60 Q86.500 104 84.700 146.500 Q55 151 25.300 146.500 Q23.500 104 25.500 60 Z',
      class: 'thread',
      'stroke-width': 0.7,
      'stroke-dasharray': '3 1.8',
    }),
    cloud(29, 142, 0.9),
    cloud(66, 71, 0.8),
    words
      ? [
          s('path', { class: 'patch', d: 'M29 78 Q55 75.500 81 78 L80.600 131 Q55 133.500 29.400 131 Z' }),
          words.map((w, i) => [
            ' ', // between the words, for those who read them by voice
            s('text', { x: 55, y: 92.5 + i * 16, 'text-anchor': 'middle', 'font-size': Math.min(13, 72 / Math.max(5, [...w].length)) }, w),
          ]),
        ]
      : [
          s('path', { class: 'patch', d: 'M42 74 Q55 72.500 68 74 L67.600 134 Q55 135.500 42.400 134 Z' }),
          [...'御守'].map((c, i) => s('text', { x: 55, y: 99 + i * 24, 'text-anchor': 'middle', 'font-size': 21, lang: 'ja' }, c)),
        ],
    s('path', { d: cordPath, class: 'cord', 'stroke-width': 3.6 }),
    s('path', { d: cordPath, class: 'twist', 'stroke-width': 3.2 }),
  );
}

export const codeWords = (code) =>
  String(code || '')
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);

/** Copy text, and say so on the button that was pressed. */
export async function copy(text, button) {
  let ok = false;
  try {
    ok = await (await import('../share/send.js')).copy(text);
  } catch {
    /* the words can still be selected */
  }
  const label = button.querySelector('[data-label]');
  label.textContent = ok ? 'Copied' : 'Select and copy the words';
  clearTimeout(label.timer);
  label.timer = setTimeout(() => {
    label.textContent = label.dataset.label;
  }, 2600);
  return ok;
}

/** Pouch, words and a copy button, for a slip. */
export function charmBlock(code) {
  const words = codeWords(code),
    text = words.join('-');
  return h(
    'div',
    { class: 'charm' },
    omamori({ width: 74 }),
    h(
      'div',
      {},
      h('p', { class: 'charm-code', translate: 'no', text }),
      h(
        'button',
        { class: 'btn small', type: 'button', onclick: (e) => copy(text, e.currentTarget) },
        icon('copy', 20),
        h('span', { 'data-label': 'Copy', text: 'Copy' }),
      ),
    ),
  );
}

/** Once, for a new visitor: the charm comes down on its cord, swings itself to rest, and goes up again when touched or after a while. */
export function hangCharm(ctx, shell, slips, code) {
  const words = codeWords(code);
  if (words.length < 2) return;
  slips.define('charm', {
    title: 'Your omamori',
    jp: 'お守り',
    build(el) {
      el.append(
        h(
          'p',
          {},
          `A charm to carry. Its three words bring this globe back ${ctx.store.kind === 'api' ? 'on another device' : 'in this browser'}.`,
        ),
        charmBlock(code),
        h('p', { class: 'small faint', text: 'Nobody can look them up for you. They also stand under More, Settings.' }),
      );
    },
  });
  const el = h(
    'button',
    {
      class: 'hung',
      type: 'button',
      'aria-label': `Your omamori, a charm to keep. Its words: ${words.join(' ')}.`,
      onclick: () => {
        slips.open('charm');
        up();
      },
    },
    omamori({ width: Math.min(118, innerWidth * 0.27, Math.max(76, innerHeight * 0.17)), words, hanging: true }),
  );
  const up = () => {
    if (el.classList.contains('up')) return;
    el.classList.add('up');
    el.inert = true;
    setTimeout(() => el.remove(), 900);
  };
  shell.append(el);
  ctx.audio.play('bell.small', { gain: 0.35 });
  ctx.say(
    `A charm for you, お守り omamori. Its three words open this globe ${ctx.store.kind === 'api' ? 'on any device' : 'again in this browser'}. Touch it to keep them.`,
    { kind: 'note' },
  );
  setTimeout(up, 75000);
  return up;
}
