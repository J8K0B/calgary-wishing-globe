import { h, bdi, slot } from '../ui/dom.js';
import { shareIcon } from './icons.js';
import { liveCard } from './live.js';
import { possessive } from '../../shared/names.js';
import { copy, globeUrl, pass, plain, tally } from './send.js';
import './share.css';

// Showing somebody the globe. One slip with four ways, each one touch away:
//   Link   the address of this globe; a friend sees the name on the buckle, the brands and the lamp
//   Card   greetings from Calgary, with a picture of this very moment, in three formats    (cards.js, card.js, letters.js, print.js)
//   Gift   shake one for a friend                                                          (gift.js)
//   Film   once round the globe, and without an end                                        (films.js, film.js, mp4.js, webm.js)
// studio.js is the photographer behind card and film. Nothing made here says how anybody voted, unless they tick a box on the card that it should.
const VIEWS = {
  card: { title: 'Greeting card', load: () => import('./cards.js').then((m) => m.cardView) },
  gift: { title: 'For a friend', load: () => import('./gift.js').then((m) => m.giftView) },
  film: { title: 'A short film', load: () => import('./films.js').then((m) => m.filmView) },
};

export async function installShare(ctx) {
  const { ui, owner } = ctx;
  let undo = null,
    turn = 0;
  const done = () => {
    turn++;
    undo?.();
    undo = null;
  };
  ui.define('share', {
    title: (d) => VIEWS[d?.view]?.title || (owner.mine ? 'Show a friend' : 'Pass it on'),
    className: 'share',
    onClose: done,
    async build(el, data, api) {
      done();
      const v = VIEWS[data?.view],
        mine = turn;
      api.el.dataset.view = data?.view || '';
      api.el.querySelector('.share-back')?.remove();
      // the next page is there before it is turned
      if (!v) {
        undo = ways(ctx, el, api);
        for (const w of Object.values(VIEWS)) w.load().catch(() => {});
        return;
      }
      const back = h(
        'button',
        { type: 'button', class: 'share-back', 'aria-label': 'Back to all ways of sharing', onclick: () => api.rebuild() },
        ui.icon('next', 22),
      );
      api.el.querySelector('.slip-head').prepend(back);
      const view = await v.load();
      if (mine === turn && el.isConnected) undo = view(ctx, el, api, data);
    },
  });
  friend(ctx);
}

/** The four ways. */
function ways(ctx, el, api) {
  const { owner, eggs } = ctx,
    mine = owner.mine,
    url = globeUrl(owner.shareId || ''),
    foot = h('div', { class: 'share-foot small' });
  const way = (id, name, text, act) =>
    h(
      'button',
      { type: 'button', class: `way way-${id}`, onclick: act },
      shareIcon(id, 34),
      h('span', { class: 'way-text' }, h('b', { text: name }), h('span', { class: 'small', text })),
    );
  const quiet = () =>
    foot.replaceChildren(
      h(
        'p',
        { class: 'faint' },
        mine
          ? 'They see your name, your brands and your lamp. Never your vote.'
          : slot('This is {0}’s globe. How they voted is their secret.', bdi(owner.firstName)),
      ),
    );
  /** What became of the link: said on the button itself, where the finger is; the address stands below. */
  const tell = (how) => {
    if (how === 'cancelled') return;
    if (mine) ctx.memory.set('link:given', true);
    const line = how === 'shared' ? 'On its way.' : how === 'copied' ? 'Link copied.' : 'Copy it below.';
    link.querySelector('.small').textContent = line;
    link.classList.toggle('done', how !== 'shown');
    ctx.ui.announce(how === 'copied' ? 'Link copied. Paste it to a friend.' : line);
    foot.replaceChildren(
      h('p', { class: 'share-url', translate: 'no', text: plain(url) }),
      how === 'shared'
        ? h(
            'button',
            { type: 'button', class: 'btn', onclick: async () => tell((await copy(url)) ? 'copied' : 'shown') },
            'Copy it as well',
          )
        : '',
    );
    if (how === 'shown') getSelection()?.selectAllChildren(foot.firstChild);
    ctx.audio.play('paper', { gain: 0.35, caption: ' ' });
    api.fit();
  };
  const link = way('link', 'Link', mine ? 'opens your globe' : 'opens this globe', async () =>
    tell(
      await pass(
        mine
          ? {
              title: 'Calgary Wishing Globe',
              text: `Look into my snow globe. The Saddledome is in it. ${tally(eggs)}`,
              url,
            }
          : { title: 'Calgary Wishing Globe', text: `Look into ${possessive(owner.firstName)} snow globe. The Saddledome is in it.`, url },
      ),
    ),
  );
  const open = (view) => () => api.rebuild({ view }),
    film = way('film', 'Film', 'a few seconds', open('film')),
    gift = way('gift', 'Gift', 'for one friend', open('gift'));
  link.disabled = gift.disabled = !owner.shareId; // no keeper, no address
  quiet();
  if (!mine) {
    el.append(
      h('div', { class: 'ways one' }, link, film),
      foot,
      h(
        'p',
        {},
        h(
          'button',
          { type: 'button', class: 'btn red', onclick: () => ctx.ui.startOwn() },
          ctx.store?.session ? 'Back to your own globe' : 'Start your own globe',
        ),
      ),
    );
    return null;
  }
  const mini = liveCard(ctx),
    card = h(
      'button',
      { type: 'button', class: 'way way-card', onclick: open('card') },
      mini.el,
      h('span', { class: 'way-text' }, h('b', { text: 'Card' }), h('span', { class: 'small', text: 'a postcard' })),
    );
  el.append(h('div', { class: 'ways' }, card, h('div', { class: 'way-list' }, link, gift, film)), foot);
  return mini.stop;
}

/** What a friend finds under "You're looking into Riley's globe.": how far they have come, and their brand. */
function friend(ctx) {
  const { owner, eggs, ui } = ctx;
  if (owner.mine) return;
  const strip = ui.root.querySelector('.visiting'),
    p = strip?.querySelector('p');
  if (!p) return;
  if (Number.isFinite(owner.brandCount)) {
    const since = new Date(owner.since),
      when = Number.isNaN(+since) ? '' : `, since ${new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long' }).format(since)}`;
    p.after(
      h(
        'p',
        { class: 'visiting-count small' },
        h('b', { text: `${owner.brandCount} of ${eggs.total}` }),
        ` ${owner.brandCount === 1 ? 'brand' : 'brands'}${when}`,
      ),
    );
  }
  const cv = h('canvas', { width: 112, height: 112, class: 'visiting-brand', 'aria-hidden': 'true' });
  strip.append(cv);
  strip.classList.add('branded');
  import('../ui/book/burn.js')
    .then(async (m) => {
      await ctx.ink.loadGlyphs(m.letterOf(owner.firstName));
      m.ownPatch(cv.getContext('2d'), { name: owner.firstName, x: 56, y: 56, size: 104 });
    })
    .catch(() => cv.remove());
}
