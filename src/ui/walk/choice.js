import { h } from '../dom.js';
import { checkBlock } from '../check.js';
import { noWords } from './homeward.js';
import { LENGTHS, NEW_YEAR, VOTE, laterOf, leftOf, longerOf, minutesOf, stopsOf } from './stops.js';

// How long do you have? The slip that opens after the name has been given, that asks again when a shorter walk is over, and that has the last word.
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function defineChoice(ctx, walk) {
  const { eggs, clock } = ctx,
    name = () => ctx.visitor?.firstName || ctx.owner?.firstName || 'friend',
    left = (level) => leftOf(level, eggs.found, clock.turned, walk.can).length,
    minutes = (level) => minutesOf(level, eggs.found, clock.turned, walk.can),
    unvoted = () => walk.can(VOTE.id);
  let picked = false;
  const press = (act) => () => {
    picked = true;
    act();
  };
  const button = (text, act, red) => h('button', { class: `btn${red ? ' red' : ''}`, type: 'button', onclick: press(act) }, text);

  const length = (l, i) => {
    const level = i + 1,
      n = minutes(level);
    return h(
      'li',
      {},
      h(
        'button',
        { class: 'walk-length paper', 'data-edge': 't b', type: 'button', 'data-length': l.id, onclick: press(() => walk.start(level)) },
        h('span', { class: 'walk-name', text: l.name }),
        ' ',
        h('b', { text: n ? `${n} min` : 'again' }),
        ' ',
        h('small', { text: plural(stopsOf(level, clock.turned, walk.built).length, 'brand') }),
      ),
    );
  };

  const views = {
    choose(el) {
      el.append(
        h('p', {
          text: `The globe shows you its secrets by itself${unvoted() ? ', and on the way you get your ballot' : ''}. Touch it at any time to look around, and go on when you like.`,
        }),
        h('ul', { class: 'walk-lengths' }, LENGTHS.map(length)),
        h(
          'div',
          { class: 'walk-ways' },
          button('Look around by myself', () => walk.alone()),
          matchMedia('(pointer: coarse)').matches
            ? h('span', { class: 'small faint', text: 'There is sound, if your phone is not on silent.' })
            : null,
        ),
      );
    },
    longer(el, { more }) {
      const next = LENGTHS[more - 1],
        n = minutes(more);
      el.append(
        h('p', {
          text: `The ${next.name.toLowerCase()} walk goes on from here. ${plural(n, 'more minute')}, and ${plural(left(more), 'more brand')} for your book.`,
        }),
        h(
          'div',
          { class: 'walk-ways' },
          button(plural(n, 'more minute'), () => walk.start(more), true),
          button('That is all for today', () => walk.music()),
        ),
      );
    },
    end(el, { level }) {
      const more = longerOf(level === 4 ? 0 : level, eggs.found, clock.turned, walk.can),
        fresh = clock.turned && level !== 4 && level !== 3 && left(4),
        later = clock.turned ? 0 : laterOf(eggs.found),
        code = ctx.store.session?.hatCheck,
        why = noWords({ code, guest: ctx.flags.guest != null }),
        vote = unvoted();
      el.append(
        h('p', {
          text: [
            `You have ${plural(eggs.count, 'brand')} of ${eggs.total}.`,
            later ? `${later} more can only be had once the year has turned.` : '',
            vote ? 'Your ballot is still waiting for you.' : clock.turned ? '' : 'Your lamp stays on until the hat goes round.',
          ]
            .filter(Boolean)
            .join(' '),
        }),
        h(
          'div',
          { class: 'walk-ways' },
          vote
            ? button(
                'Take my ballot',
                () => {
                  walk.over();
                  ctx.ui.open('vote');
                },
                true,
              )
            : null,
          button('Look around', () => walk.over(), !vote),
          fresh ? button(plural(fresh, 'brand of the New Year', 'brands of the New Year'), () => walk.start(4)) : null,
          more && !fresh
            ? button(`${plural(minutes(more), 'more minute')}: the ${LENGTHS[more - 1].name.toLowerCase()} walk`, () => walk.start(more))
            : null,
        ),
        // the words stay here until they are put away: whoever writes them down needs time
        level === 4 ? '' : h('section', { class: 'sect' }, why ? h('p', { class: 'small', text: why }) : checkBlock(ctx, code)),
      );
    },
  };
  const titles = {
    choose: () => `How long do you have, ${name()}?`,
    longer: ({ level }) => `That was the ${LENGTHS[level - 1].name.toLowerCase()} walk`,
    end: ({ level }) =>
      level === 4 ? `Happy New Year, ${name()}` : clock.turned ? `See you tomorrow, ${name()}` : `See you at New Year, ${name()}`,
  };
  let view = 'choose';
  ctx.ui.define('walk', {
    title: (d) => titles[d?.view ?? 'choose'](d ?? {}),
    className: 'walk-slip',
    build(el, data) {
      picked = false;
      view = data?.view ?? 'choose';
      views[view](el, data ?? {});
    },
    onClose() {
      if (!picked) walk.closed(view);
    },
  });
  return { newYear: () => `${plural(left(4), 'new brand')} (${NEW_YEAR.minutes} min)` };
}
