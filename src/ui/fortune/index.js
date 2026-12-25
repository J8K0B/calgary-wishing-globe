import { h, bdi, slot } from '../dom.js';
import { RANKS } from '../../rites/fortune/cast.js';
import { picture } from './pictures.js';
import './fortune.css';

// The card of the day, as it lies in your hand: its picture, a verse, three pieces of advice and a number. What it says comes from src/rites/fortune.
//   ctx.ui.open('fortune')     today's card
const long = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-CA', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
};
const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act }, text);

export function installFortune(ctx) {
  const rite = ctx.systems?.fortune,
    { ui } = ctx;
  if (!rite) return;
  ui.define('fortune', {
    title: 'Your fortune',
    kicker: () => `One card a day · ${long(ctx.clock.dayKey())}`,
    className: 'fortune',
    build(el, data, api) {
      const s = rite.today(),
        r = RANKS[s.rank];
      api.el.dataset.rank = s.gone ? 'gone' : s.rank;
      if (!s.drawn) {
        el.append(
          h('p', {
            text: 'The old announcer on the midway has a card for you. He has called ten thousand rides, and he was right about most of them.',
          }),
          h(
            'p',
            {},
            button('Pull the lever', () => rite.draw(), 'red'),
          ),
        );
        return;
      }
      if (s.gone) {
        el.append(
          h(
            'p',
            { class: 'fortune-word' },
            slot(
              s.gone === 'gopher'
                ? 'Nothing is written here, {0}. The gopher had it for lunch.'
                : 'Nothing is written here, {0}. The coyote took it for a walk and came back without it.',
              bdi(s.name),
            ),
          ),
          h('p', { text: 'The day is yours, and there is a new card tomorrow.' }),
        );
        return;
      }
      const fig = h('div', { class: 'fortune-card', role: 'img', 'aria-label': `The card says: ${r.name}` });
      el.append(
        fig,
        h('p', { class: 'small faint fortune-means', text: r.means }),
        h('p', { class: 'fortune-word' }, slot(r.word, bdi(s.name))),
        h(
          'p',
          { class: 'fortune-verse' },
          s.verse.map((line, i) => [i ? ' ' : null, h('span', { text: line })]),
        ),
        h(
          'dl',
          { class: 'fortune-advice' },
          s.advice.map((a) => h('div', {}, h('dt', { class: 'kicker', text: a.name }), h('dd', { text: a.line }))),
        ),
        h(
          'p',
          { class: 'fortune-number' },
          h('b', { text: s.number }),
          h('span', {}, h('span', { class: 'kicker', text: 'Lucky number' }), h('span', { class: 'fortune-note', text: s.note })),
        ),
        r.kick
          ? h(
              'div',
              { class: 'fortune-kick' },
              h('p', { class: 'small', text: 'You do not have to keep it.' }),
              h(
                'p',
                {},
                button('Feed it to the gopher', () => rite.feed(), 'red'),
                rite.helper() ? button('Give it to the coyote', () => rite.give()) : null,
              ),
            )
          : null,
        h('p', {
          class: 'small faint',
          text:
            data?.again ||
            (r.kick ? 'One a day. The next one is better, he has looked.' : 'One a day. It is kept in your Brand Book until midnight.'),
        }),
      );
      const sheet = data?.sheet;
      if (data) data.sheet = null;
      const lay = (canvas) => {
        if (canvas) fig.replaceChildren(canvas);
        api.fit();
      };
      if (sheet) {
        sheet.landing = true;
        fig.classList.add('open');
        sheet.into(fig).then(() => {
          fig.classList.remove('open');
          lay(sheet.el.querySelector('canvas'));
        });
      } else picture(s.rank).then(lay);
    },
  });
  ui.tool({ id: 'fortune', act: () => rite.ask() });
}
