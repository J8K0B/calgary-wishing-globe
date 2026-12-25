import { h } from '../dom.js';
import { charmBlock } from '../charm.js';
import { keepWords } from './farewell.js';
import { LENGTHS, NEW_YEAR, laterOf, leftOf, longerOf, minutesOf, stampsOf } from './stops.js';

// How long do you have? The slip that opens after the name has been given, that asks again when a shorter walk is over, and that says goodbye.
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function defineChoice(ctx, walk) {
  const { eggs, clock } = ctx,
    name = () => ctx.visitor?.firstName || ctx.owner?.firstName || 'Traveller',
    left = (level) => leftOf(level, eggs.found, clock.turned).length,
    minutes = (level) => minutesOf(level, eggs.found, clock.turned);
  let picked = false;
  const press = (act) => () => {
    picked = true;
    act();
  };
  const button = (text, act, seal) => h('button', { class: `btn${seal ? ' seal' : ''}`, type: 'button', onclick: press(act) }, text);
  /** What a wish is for, and why to come back. */
  const promise = () =>
    clock.turned
      ? 'Come back tomorrow to see if your wish matches with someone else’s. Then your match and wish will be revealed.'
      : 'Come back when the year turns to see if your wish matches with someone else’s, and your match and wish will be revealed.';
  const later = () => {
    const n = clock.turned ? 0 : laterOf(eggs.found);
    return n ? `${plural(n, 'more stamp')} can only be collected after the New Year, when you check back.` : '';
  };

  const length = (l, i) => {
    const level = i + 1,
      stamps = stampsOf(level, clock.turned),
      n = minutes(level);
    return h(
      'li',
      {},
      h(
        'button',
        {
          class: 'walk-length',
          type: 'button',
          'data-length': l.id,
          onclick: press(() => walk.start(level)),
        },
        h('span', { class: 'walk-name', text: l.name }),
        ' ',
        h('b', { text: n ? `${n} min` : 'again' }),
        ' ',
        h('small', { text: plural(stamps, 'stamp') }),
      ),
    );
  };

  const views = {
    choose(el) {
      el.append(
        h('p', {
          text: 'The globe shows you its secrets by itself. Touch it at any time to look around, then go back to the walk.',
        }),
        h('ul', { class: 'walk-lengths' }, LENGTHS.map(length)),
        h('p', { class: 'walk-sound small faint', text: 'Turn off silent mode to hear sound.' }),
        h(
          'div',
          { class: 'walk-alone' },
          button('Look around by myself', () => walk.alone()),
        ),
        h('p', { class: 'walk-wish', text: `Every walk ends with your wish for 2027. ${promise()}` }),
      );
    },
    longer(el, { level, more }) {
      const next = LENGTHS[more - 1],
        n = minutes(more);
      el.append(
        h('p', {
          text: `Would you like to spend ${plural(n, 'more minute')} on the ${next.name.toLowerCase()} walk? It has ${plural(left(more), 'more stamp')} for you.`,
        }),
        h(
          'div',
          { class: 'walk-ways' },
          button(plural(n, 'more minute'), () => walk.start(more), true),
          button(walk.wished ? 'That is all for today' : 'Make my wish now', () => walk.wish()),
        ),
        ...[level < 4 && later()].filter(Boolean).map((t) => h('p', { class: 'small', text: t })),
      );
    },
    end(el, { level }) {
      const more = longerOf(level === 4 ? 0 : level, eggs.found, clock.turned),
        fresh = clock.turned && level !== 4 && level !== 3 && leftOf(4, eggs.found).length,
        code = ctx.store.session?.charmCode;
      el.append(
        h('p', {
          text: [`You have ${plural(eggs.count, 'stamp')} of ${eggs.total}.`, level === 4 ? '' : promise()].filter(Boolean).join(' '),
        }),
        // the words stay here until they are put away: whoever writes them down needs time
        ...(level === 4
          ? []
          : [
              h(
                'section',
                { class: 'sect walk-charm' },
                h('p', { text: keepWords({ code, guest: !!ctx.flags.guest, kind: ctx.store.kind }) }),
                code ? charmBlock(code) : null,
              ),
            ]),
        h(
          'div',
          { class: 'walk-ways' },
          button('Look around', () => walk.over(), true),
          fresh ? button(`${plural(fresh, 'stamp')} of the New Year`, () => walk.start(4)) : null,
          more && !fresh
            ? button(`${plural(minutes(more), 'more minute')}: the ${LENGTHS[more - 1].name.toLowerCase()} walk`, () => walk.start(more))
            : null,
        ),
      );
    },
  };
  const titles = {
    choose: () => `How long do you have, ${name()}?`,
    longer: ({ level }) => `That was the ${LENGTHS[level - 1].name.toLowerCase()} walk`,
    end: ({ level }) => {
      if (level === 4) return `Happy New Year, ${name()}`;
      if (clock.turned) return `Your wish is hanging, ${name()}`;
      return `See you ${clock.date().getMonth() ? 'next year' : 'when the year turns'}, ${name()}`; // where it is January some hours before New York
    },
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
  return { newYear: () => `${plural(left(4), 'new stamp')} (${NEW_YEAR.minutes} min)` };
}
