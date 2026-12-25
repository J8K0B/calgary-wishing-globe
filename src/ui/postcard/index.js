import { h, bdi } from '../dom.js';
import { block, disc, bar } from '../icons.js';
import { CARDS, cardById } from '../../rites/postcards.js';
import { envelope, front, postmark, stamp } from './faces.js';
import { paw } from './paw.js';
import { cornerTag } from './tag.js';
import './postcard.css';

// Two slips. A postcard: its front as it was printed, and under it what C. has written. And the mailbox, where everything lies that has been read.
//
//   ctx.ui.open('postcard', { id, sheet })     sheet: the card that is just coming out of the globe (rites/post/paper.js). It lies down on the slip
//   ctx.ui.open('post')
const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act }, text);
/** The mailbox on the plaza, with its flag up or down. */
const mailbox = (up) =>
  block(
    [
      'M4 12.6C4 8.4 7 6 10.6 6L22 5.8C25.8 5.8 28.4 8.6 28.4 12.4L28.2 21.6L4.2 22ZM6.4 12.8L6.5 19.8L14.4 19.7L14.3 12.6C14.3 9.8 12.6 8.4 10.4 8.4C8 8.4 6.4 10 6.4 12.8ZM8 13.2L12.8 13.1L12.8 14.9L8 15Z',
      bar(16.4, 21.4, 16.6, 29.4, 3.4, 3.8),
    ],
    up ? ['M20.6 15.2L20.4 2.4L28.8 2.2L28.7 6.8L23 7L23.1 15.2Z', disc(21.8, 15, 1.7)] : [bar(21.6, 14.6, 28.6, 14.4, 2.6)],
  );

export function installPostcard(ctx) {
  const { bus, clock, ui } = ctx;
  const mine = () => ctx.owner?.mine !== false,
    name = () => ctx.owner?.firstName || '',
    today = () => clock.dayKey(),
    kept = () => ctx.post.kept ?? [];
  /** "December 26", from '2026-12-26' */
  const spoken = (day) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Intl.DateTimeFormat('en-CA', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
  };
  const dayOf = (id) => kept().find((q) => q.id === id)?.day ?? today();

  // ---- a card --------------------------------------------------------------------------------------------------------------------------
  /** Where the globe shows the same thing. It is called by its id, and if it is not to be seen just now (a magpie sleeps at night), there is still the whole globe. */
  function look(c) {
    const t = c.look?.id && ctx.touch.get(c.look.id);
    ui.close();
    if (t?.enabled()) ctx.rig.focusOn(t, { seconds: 2.6 });
    else ctx.rig.home();
  }
  ui.define('postcard', {
    title: (d) => cardById[d?.id]?.title ?? 'A postcard',
    kicker: (d) => `A postcard · ${spoken(dayOf(d?.id))}`,
    className: 'card-slip',
    build(el, data, api) {
      const c = cardById[data?.id];
      if (!c) return;
      const day = dayOf(c.id),
        fig = h('div', { class: 'card-figure', role: 'img', 'aria-label': `The front of the card. ${c.alt}` }),
        others = kept().filter((q) => q.id !== c.id).length;
      el.append(
        fig,
        h(
          'div',
          { class: 'card-words' },
          h('div', { class: 'card-post', 'aria-hidden': 'true' }, stamp(), postmark(day)),
          h('p', { class: 'hand', dir: 'auto' }, bdi(name() ? `${name()},` : 'Hello,')),
          h('p', { class: 'hand', text: c.back }),
          h('p', { class: 'hand card-sign' }, 'C.', paw('card-paw')),
        ),
        h(
          'p',
          { class: 'card-acts' },
          button(c.look?.text ?? 'Show me the globe', () => look(c)),
          others ? button('The other cards', () => ui.open('post')) : null,
        ),
      );
      const { sheet } = data;
      data.sheet = null;
      const lay = (canvas) => {
        fig.replaceChildren(canvas);
        api.fit();
      };
      if (sheet) {
        // it is on its way down here: the place stays free until it lies in it
        sheet.landing = true;
        fig.classList.add('open');
        const done = () => {
          fig.classList.remove('open');
          lay(sheet.el.querySelector('canvas') ?? fig.firstChild);
        };
        sheet.into(fig).then(done);
      } else front(ctx, c.id, 1200, day).then(lay);
    },
  });

  // ---- the mailbox ---------------------------------------------------------------------------------------------------------------------
  const empty = () => {
    if (!CARDS.length) return '';
    return ctx.me?.ballot || ctx.clock.turned
      ? 'Nothing in it yet. Somebody is still looking for a pen.'
      : 'Nothing in it yet. The first postcard comes tomorrow, or as soon as your ballot is in the hat.';
  };
  const left = () => CARDS.filter((c) => !c.on && !kept().some((q) => q.id === c.id)).length;
  ui.define('post', {
    title: 'The mailbox',
    kicker: () => (mine() ? (name() ? `Post for ${name()}` : 'Post') : 'Somebody else’s post'),
    className: 'post-slip',
    build(el, data, api) {
      if (!mine()) {
        el.append(h('p', {}, 'This is ', bdi(name()), '’s mailbox. We looked at the stamps and closed the door again.'));
        return;
      }
      const list = kept(),
        n = ctx.post.waiting;
      if (n)
        el.append(
          h('p', { text: n > 1 ? `${n} things are waiting for you.` : 'Something is waiting for you.' }),
          h(
            'p',
            {},
            button('Take it', () => ctx.post.take(), 'red'),
          ),
        );
      if (!list.length && !n) el.append(h('p', { text: empty() }));
      if (list.length) {
        const grid = h('ul', { class: 'post-list' });
        for (const q of list) {
          const pic = h('span', { class: 'post-pic', 'aria-hidden': 'true' });
          grid.append(
            h(
              'li',
              {},
              h(
                'button',
                { type: 'button', class: 'post-item', 'data-kind': q.kind, onclick: () => q.open?.() },
                pic,
                h('span', { class: 'post-name', text: q.title }),
                q.day ? h('small', { class: 'faint', text: `Came on ${spoken(q.day)}` }) : null,
              ),
            ),
          );
          (q.kind === 'postcard' ? front(ctx, q.id, 360, q.day) : envelope(ctx, 360).then((e) => e.back)).then((c) => {
            pic.replaceChildren(c);
            api.fit();
          });
        }
        el.append(grid);
      }
      const more = left();
      if (list.length && !n)
        el.append(
          h('p', {
            class: 'small faint',
            text: more
              ? `One postcard a day. ${more === 1 ? 'One more is' : `${more} more are`} on the way.`
              : 'That was all of them. The coyote says it was a pleasure, and asks for nothing.',
          }),
        );
    },
  });

  // ---- under More --------------------------------------------------------------------------------------------------------------------------
  const hint = () =>
    ctx.post.waiting
      ? 'There is post for you.'
      : kept().length
        ? `${kept().length === 1 ? 'One piece' : `${kept().length} pieces`} of post, kept for you.`
        : 'Where the coyote brings the post.';
  const tool = () =>
    ui.tool({
      id: 'post',
      label: 'The mailbox',
      panel: 'post',
      order: 12,
      hint: hint(),
      icon: () => mailbox(ctx.post.waiting > 0),
      when: mine,
    });
  tool();
  for (const e of ['letter', 'postcard', 'owner', 'memory:cleared']) bus.on(e, tool);
  // ---- and while there is something, a tag at the edge: the coyote is small from out here
  const tag = cornerTag(ctx, { icon: mailbox(true), text: 'Post for you', act: () => ctx.post.take() });
  const news = ({ here } = {}) => {
    tag.hidden = !here;
    if (ui.panel === 'post') ui.rebuild('post');
  };
  bus.on('letter', news);
  news({ here: ctx.systems.post?.here });
}
