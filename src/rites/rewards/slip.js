import { h, s } from '../../ui/dom.js';
import { bar, block, cut, disc, star } from '../../ui/icons.js';
import { print } from '../../ui/postcard/paw.js';
import { GIFTS, LEATHERS, PLACES, ahead, giftById, today } from './row.js';
import './slip.css';

// The slip 'rewards': a card with fourteen places, and the coyote puts a paw on one every day somebody comes by. Under it what the days have brought.
const CUTS = {
  pin: [
    `M2.6 7.4Q16 21.6 29.4 7.4L30 12.2L26.8 25.4H5.2L2 12.2Z${cut(3, 11, 29, 11, 1.5, 4.6)}${[8.6, 13.4, 18.6, 23.4].map((x) => cut(x, 18.2, x, 24.2, 1)).join('')}`,
    '',
  ],
  mitts: [
    `M9.4 28.6L9 22.8C5.6 21.2 3 17.4 4.4 15.2C5.8 13.4 8 15.2 9.2 16.8C8.6 9 11 3.6 15.8 3.6C21.4 3.6 23.8 9 23 17.2L22.6 22.8L22.8 28.6Z${cut(9, 23.6, 22.6, 23.6, 1.6)}${cut(16.2, 8.6, 16.2, 17.4, 1.1)}${cut(12.4, 11, 20, 15, 1.1)}${cut(20, 11, 12.4, 15, 1.1)}`,
    '',
  ],
  leather: [
    `M5 4.6C9 6.8 12.4 3.6 16 4.4C20 3.6 23 6.8 27 4.6C25.8 9 27.8 12.4 26.6 16C27.8 19.6 26 23 27.2 27.4C23 25.6 20 28.4 16 27.4C12 28.4 9 25.6 4.8 27.4C6 23 4.2 19.6 5.400 16C4.200 12.400 6.200 9 5 4.6Z${star(16, 16, 5, 6.4, 3)}${[0, 72, 144, 216, 288].map((a) => disc(16 + 8.6 * Math.sin((a * Math.PI) / 180 + 0.63), 16 - 8.6 * Math.cos((a * Math.PI) / 180 + 0.63), 0.9)).join('')}`,
    '',
  ],
  stub: [
    `M3 8.4L25.400 7.800L26.600 10L25.400 12.200L26.600 14.400L25.400 16.600L26.600 18.800L25.400 21L26.600 23.200L3.200 23.800V19.200A3.100 3.100 0 0 0 3.200 13Z${star(15.4, 15.8, 5, 5.2, 2.2)}${cut(7.6, 11, 7.6, 21, 1)}`,
    '',
  ],
  buckle: [`${disc(16, 16, 14, 10.6)}${disc(16, 16, 11.8, 8.6)}${disc(16, 16, 10.6, 7.5)}${star(16, 16.2, 5, 6, 2.6)}`, ''],
  fireworks: [
    [
      star(17, 12, 11, 10.6, 3.4),
      bar(16.4, 23.4, 14.6, 30, 1.6, 1),
      ...[[4, 8], [28.8, 20.6], [5.6, 20.6], [28.6, 4]].map(([x, y]) => star(x, y, 4, 2.6, 0.9)), // prettier-ignore
    ],
    '',
  ],
};
/** The cut that stands for a gift, 32 x 32. */
export const cutOf = (id) => block(...CUTS[id]);
export const pawIcon = (size = 28) =>
  s('svg', { class: 'icon', viewBox: '0 0 32 32', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' }, print());

/** The card. days: how many places are marked. */
function card(days) {
  const n = Math.min(days, PLACES),
    g = [];
  for (let i = 1; i <= PLACES; i++) {
    const x = 35 + ((i - 1) % 7) * 45.7,
      y = i <= 7 ? 79 : 129,
      gift = GIFTS.find((q) => q.days === i),
      there = i <= n,
      lean = Math.sin(i * 2.7) * 13;
    g.push(
      s(
        'g',
        {
          class: `place${there ? ' there' : ''}${i === n ? ' today' : ''}${gift ? ' brings' : ''}`,
          transform: `translate(${x.toFixed(1)} ${y})`,
        },
        s('circle', { class: 'place-ring', r: 18.5 }),
        gift
          ? s('path', {
              class: 'place-gift',
              transform: 'scale(.76) translate(-16 -16)',
              d: [CUTS[gift.id][0]].flat().join(''),
              'fill-rule': 'evenodd',
            })
          : s('text', { class: 'place-no', y: 6.5, text: i }),
        there
          ? s('g', { class: 'place-paw' }, s('g', { transform: `translate(${(Math.sin(i * 4.1) * 2.4).toFixed(1)} ${(Math.cos(i * 3.3) * 2).toFixed(1)}) rotate(${lean.toFixed(1)}) scale(1.16) translate(-16 -17)` }, print())) // prettier-ignore
          : null,
      ),
    );
  }
  return s(
    'svg',
    {
      class: 'row-card',
      viewBox: '0 0 344 162',
      role: 'img',
      'aria-label': `A card with fourteen places, and a paw print on ${n === 1 ? 'the first' : n === PLACES ? 'every one' : `${n} of them`}.`,
    },
    s('rect', { class: 'card-edge', x: 5, y: 5, width: 334, height: 152, rx: 3 }),
    s('rect', { class: 'card-line', x: 9.5, y: 9.5, width: 325, height: 143, rx: 1.5 }),
    s('text', { class: 'card-title', x: 172, y: 40, text: 'Good for fourteen days' }),
    ...[-1, 1].map((q) => s('path', { class: 'card-star', d: star(172 + q * 136, 33, 5, 6.4, 2.6) })),
    g,
  );
}

/** ctx.ui.define('rewards', ...). `api` is ctx.rewards, see rewards.system.js. */
export const slip = (ctx, api) => ({
  title: 'For coming back',
  kicker: () => (api.days > 1 ? `Day ${api.days} in a row` : 'One paw a day'),
  className: 'rewards-slip',
  build(el) {
    const { list, fresh, next, left, days } = api;
    const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act }, text);
    const go = {
      pin: () => button('Look', () => api.look('pin')),
      mitts: () => button('Look', () => api.look('mitts')),
      buckle: () => button('Look', () => api.look('buckle')),
      stub: () => button('Look', () => api.look('stub')),
      fireworks: () => button('Light them', () => api.light(), 'red gift-act'),
    };
    el.append(
      h('p', { class: 'row-today', text: today({ streak: days, days: ctx.visits?.days ?? days }, api.best) }),
      card(days),
      h(
        'p',
        { class: 'row-next' },
        h('b', { text: ahead({ next, left }) }),
        next ? ' Miss a day and the row begins again. Nothing else happens.' : '',
      ),
    );
    if (!list.length) return;
    // the newest first: that is what one came to see
    el.append(
      h(
        'ul',
        { class: 'gifts', 'aria-label': 'What your days have brought' },
        [...list]
          .reverse()
          .map((id) =>
            h(
              'li',
              { class: fresh.includes(id) ? 'new' : null },
              cutOf(id),
              h(
                'div',
                { class: 'gift-text' },
                h(
                  'span',
                  { class: 'gift-name' },
                  giftById[id].name,
                  fresh.includes(id) ? h('span', { class: 'gift-new', text: 'new' }) : null,
                ),
                h('small', { text: giftById[id].what }),
                id === 'leather' ? hides(api) : null,
              ),
              go[id]?.(),
            ),
          ),
      ),
    );
  },
});
/** Four hides, as the saddler lays them on the counter. */
function hides(api) {
  return h(
    'fieldset',
    { class: 'hides' },
    h('legend', { class: 'vh', text: 'The leather of the base' }),
    LEATHERS.map(([id, text]) =>
      h(
        'label',
        { class: 'hide' },
        h('input', { class: 'vh', type: 'radio', name: 'hide', value: id, checked: id === api.leather, onchange: () => api.choose(id) }),
        h('span', { class: 'hide-piece', 'data-hide': id, 'aria-hidden': 'true' }),
        h('span', { class: 'hide-name', text }),
      ),
    ),
  );
}
