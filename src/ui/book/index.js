import { h, s } from '../dom.js';
import { CATALOG, GROUPS, byId } from '../../eggs/catalog.js';
import { STYLES, ownBrand } from './brands.js';
import { burnIn, canvas, coldBrand, hash, leatherPatch, letterOf, markOf, pen, seedOf } from './burn.js';
import { concho, cover, hides } from './leather.js';
import { glyphs } from '../../core/fonts.js';
import { NAMES, describe, firstSigns, lastTitle, listPages, plate, readsFor, sign, signs, words } from './pages.js';
import { picture } from './prints.js';
import { createTurner } from './turn.js';
import './book.css';

// The Brand Book: a rancher's tally book with a carved cover, laced at the spine. One page for each secret: its brand on a piece of leather, a small print
// and the story. A page nobody has found yet has the riddle, and the brand sketched in chalk.
//
//   ctx.ui.open('book')                 where it was last closed, or at the newest page the iron has not been to yet
//   ctx.ui.open('book', { id })         at that secret            { page: 'owner' | 'legend' | 'fortune' | 'last' }
// Mechanics are in turn.js, words in pages.js, brands in brands.js, leather and fire in burn.js, press.js and leather.js, the prints in prints.js.
const GAP = { rim: 9, stack: 5 };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const { min, max, round, floor, abs, sign: sgn } = Math;

export async function installBook(ctx) {
  const { bus, eggs, ui } = ctx,
    fresh = eggs.fresh || new Set();
  const small = new Map(); // the brands of the index, once they have been drawn
  let last = null, //         key of the page it was closed at
    open = null, //           the book while it is open
    art = null; //            the carved cover, once it is wanted: { key, done }
  const isNew = (id) => fresh.has(id) && eggs.found.has(id),
    waiting = () => [...fresh].filter(isNew);
  const branded = (id) => {
    eggs.branded?.(id);
    fresh.delete(id);
    if (!waiting().length) ui.tool({ id: 'book' });
  };
  const fonts = () => Promise.race([glyphs(`Brand Book 89’ ${ctx.owner?.firstName || ''}`), pause(1500)]);
  /** The cover is carved for a shape, not for a size: h is how many times as high as wide. */
  function carve(shape, w) {
    const name = ctx.owner?.firstName || '',
      tall = round(shape * 12) / 12,
      key = `${tall}|${w}|${name}`;
    if (art?.key !== key)
      art = {
        key,
        done: fonts()
          .then(() => cover(w, round(w * tall), { name }))
          .catch((e) => {
            console.error('[book] cover', e);
            return null;
          }),
      };
    return art.done;
  }
  /** Somebody who has just found something may want to look at the book: have the leather ready. */
  function warm() {
    if (open || ctx.calm || ctx.flags.still) return;
    const wide = innerWidth > innerHeight;
    hides();
    carve(wide ? 1.84 : 1.38, wide ? 500 : 374);
  }

  function build(el, data, api) {
    open?.end();
    const slip = api.el,
      calm = () => ctx.calm,
      still = () => ctx.flags.still;
    let pages = [],
      face = 0,
      high = 0,
      per = 1, // pages of the book for one secret: 1, or 2 where there is little room
      dead = false,
      turned = 0,
      busy = null,
      opening = true,
      wish = null;
    const dpr = min(2.5, max(1.5, devicePixelRatio || 1)),
      arts = new Map(); // key -> the picture side of a page
    slip.dataset.book = '';

    // ---- the book as an object
    const stagePages = h('div', {
        class: 'book-pages',
        role: 'group',
        'aria-roledescription': 'book',
        'aria-label': 'Pages',
        'data-noswipe': true,
      }),
      right = h('i', { class: 'book-stack', 'data-side': 'r' }),
      left = h('i', { class: 'book-stack', 'data-side': 'l' }),
      seam = s('svg', { class: 'book-seam', 'aria-hidden': 'true' }),
      board = h('div', { class: 'book-board', 'aria-hidden': 'true' }, seam, right, left),
      lace = s('svg', { class: 'book-lace', 'aria-hidden': 'true' }),
      strap = h('div', { class: 'book-strap' }, h('i', { class: 'strap-end' })),
      out = h('div', { class: 'lid-out' }),
      inside = h('div', { class: 'lid-in' }),
      lid = h('div', { class: 'book-lid', 'aria-hidden': 'true' }, out, inside),
      stage = h('div', { class: 'book-stage' }, board, stagePages, lace, lid, strap);
    const button = (name, label, act, icon) =>
      h('button', { class: 'book-key', type: 'button', 'data-key': name, 'aria-label': label, title: label, onclick: act }, icon);
    // while the cover is still going over, the last wish is kept
    const soon = (f) => {
      if (opening) wish = f;
      else f();
    };
    const prev = button('prev', 'Previous page', () => soon(() => turner.step(-1)), ui.icon('next', 24)),
      next = button('next', 'Next page', () => soon(() => turner.step(1)), ui.icon('next', 24)),
      all = button(
        'index',
        'All brands at a glance',
        () => sheet(list.hidden),
        [0, 1, 2, 3, 4, 5].map(() => h('i')),
      );
    const where = h('span', { class: 'book-where' }),
      nav = h('div', { class: 'book-nav', role: 'group', 'aria-label': 'Turn the pages' }, all, prev, where, next),
      list = h('div', { class: 'book-index', hidden: true, 'data-noswipe': true, tabindex: '-1' });
    const hint = h('p', { class: 'book-hint', role: 'status' }),
      wrap = h('div', { class: 'book-wrap' }, stage, list);
    el.append(wrap, nav);
    const head = slip.querySelector('.slip-head');
    head.classList.remove('hinting');
    head.querySelector('.book-hint')?.remove();
    head.append(hint);

    // ---- pictures
    /** How large the print and the leather are on a page. */
    const sizes = () => {
      const pw = floor(per === 1 ? min(face - 44, high * 0.43) : min(face - 22, (high - 104) * 1.16)),
        ph = round((pw * 100) / 120);
      return {
        pw,
        ph,
        leather: round(per === 1 ? max(92, min(122, face * 0.39)) : min(116, face * 0.66, high - ph + 18)),
        big: round(min(face * 0.74, high * (per === 1 ? 0.6 : 0.58))),
      };
    };
    const box = (cls, w, hh = w) => {
      const c = h('div', { class: cls });
      c.style.setProperty('width', `${w}px`);
      c.style.setProperty('height', `${hh}px`);
      return c;
    };
    /** The picture side of a page: { el, done, ... }. Everything in it is drawn once and kept until the page is far away. */
    function artOf(item) {
      let q = arts.get(item.key);
      if (q) return q;
      const z = sizes();
      q = { item, z, el: h('div', { class: 'leaf-art', 'data-kind': item.kind }) };
      arts.set(item.key, q);
      if (item.kind === 'owner') q.el.append(plate(ctx));
      else if (item.kind === 'legend') {
        if (per === 2)
          q.el.append(
            h('p', { class: 'title leaf-title', 'aria-hidden': 'true', text: 'How to read a brand' }),
            h('p', { class: 'leaf-foot', text: 'From the left, from the top, from the outside in.' }),
            signs(0, firstSigns(ctx)),
          );
      } else {
        if (item.kind !== 'last') {
          const card = box('leaf-card', z.pw, z.ph);
          card.style.setProperty('--turn', `${(((hash(item.key) % 100) / 100 - 0.5) * 1.5).toFixed(2)}deg`);
          q.card = card;
          q.el.append(card);
          card.dataset.empty = item.kind === 'egg' && !item.found ? '' : 'no';
        }
        q.S = item.kind === 'last' ? z.big : z.leather;
        if (item.full && per === 2) q.el.append((q.title = h('p', { class: 'title leaf-title', text: lastTitle(ctx) })));
        q.patch = box('leaf-patch', q.S);
        if (item.kind !== 'fortune') q.el.append(q.patch);
        q.el.setAttribute('role', 'img');
        q.el.setAttribute(
          'aria-label',
          item.kind === 'last' ? aboutLast() : item.kind === 'fortune' ? 'A crystal ball with a star in it.' : describe(ctx, item),
        );
      }
      q.done = paint(q).catch((e) => {
        if (!dead) console.error(`[book] ${item.key}`, e);
      });
      return q;
    }
    const aboutLast = () =>
      eggs.own ? `Burned into leather, your own brand: ${eggs.own.reads}.` : 'A piece of leather with nothing on it yet.';
    async function paint(q) {
      const { item, z } = q;
      if (item.kind === 'owner' || item.kind === 'legend') return;
      const show = (into, c) => {
        if (dead) return;
        into.querySelector(':scope > canvas:not(.burn-over)')?.remove();
        into.prepend(c);
      };
      await fonts();
      if (dead) return;
      const S = round(q.S * dpr),
        name = ctx.owner?.firstName || '';
      if (item.kind === 'last') {
        q.leather = async (state) => {
          const mark = markOf(ctx, 'own');
          show(q.patch, await leatherPatch(mark || { strokes: [] }, S, { state, seed: hash(`own:${mark?.reads}`), margin: 0.22 }));
        };
        await q.leather(eggs.own ? 'found' : 'none');
        return;
      }
      const jobs = [];
      if (item.kind === 'fortune' || item.found)
        jobs.push(
          picture(item.kind === 'egg' ? item.id : 'fortune', round(z.pw * min(2, dpr)), { name }).then((c) => c && show(q.card, c)),
        );
      if (item.kind === 'egg') {
        const mark = markOf(ctx, item.id);
        q.leather = async (state) => show(q.patch, await leatherPatch(mark, S, { state, seed: seedOf(ctx, item.id), margin: 0.2 }));
        jobs.push(q.leather(!item.found ? 'chalk' : isNew(item.id) ? 'none' : 'found'));
      }
      await Promise.all(jobs);
    }
    /** Pictures far from the open page are let go. */
    function tidy() {
      if (arts.size <= 12) return;
      const near = new Set(),
        k = per === 1 ? 2 : 1;
      for (let i = (turner.at - 1) * k; i < (turner.at + 2) * k; i++) near.add(pages[i]?.key);
      for (const [key, q] of arts)
        if (!near.has(key) && !q.el.isConnected) {
          for (const c of q.el.querySelectorAll('canvas')) c.width = 0;
          arts.delete(key);
        }
    }

    // ---- pages
    const blank = (side) => h('div', { class: 'leaf', 'data-side': side, 'data-part': 'blank', 'aria-hidden': 'true' });
    function leaf(item, part, side, no) {
      if (!item) return blank(side);
      if (item.kind === 'spare') {
        const q = blank(side);
        q.append(h('p', { class: 'leaf-spare hand', text: 'Room for next year.' }));
        return q;
      }
      const q = h(part === 'art' ? 'div' : 'article', {
        class: 'leaf',
        'data-side': side,
        'data-part': part,
        'data-kind': item.kind,
        'data-key': item.key,
        'data-found': item.found,
        'data-new': !!item.id && isNew(item.id),
      });
      if (part !== 'words') q.append(artOf(item).el);
      if (part !== 'art') {
        const w = words(ctx, item, per === 2),
          title = w.querySelector('h3[id]');
        if (title) q.setAttribute('aria-labelledby', title.id);
        else if (item.kind === 'egg') q.setAttribute('aria-label', 'Not found yet');
        if (item.kind === 'last' && item.full) w.append(irons());
        q.append(w);
      }
      if (part !== 'art' || per === 1) q.append(h('span', { class: 'leaf-number', 'aria-hidden': 'true', text: String(no) }));
      return q;
    }
    const make = (i, side) => {
      if (per === 2) return leaf(pages[i], side === 'l' ? 'art' : 'words', side, i + 1);
      const n = i * 2 + (side === 'r' ? 1 : 0),
        end = pages[i * 2]?.kind === 'last' && pages[i * 2];
      return end ? leaf(end, side === 'l' ? 'art' : 'words', side, n + 1) : leaf(pages[n], 'both', side, n + 1);
    };
    /** The last page always has both sides for itself. Where two secrets lie side by side, what comes before it has to come out even. */
    function gather() {
      pages = listPages(ctx);
      if (per === 1 && pages.length % 2 === 0) pages.splice(-1, 0, { kind: 'spare', key: 'spare' });
    }
    const visible = () =>
      (per === 1 ? pages.slice(turner.at * 2, turner.at * 2 + 2) : pages.slice(turner.at, turner.at + 1)).filter((p) => p.kind !== 'spare');
    const turner = createTurner({
      stage: stagePages,
      make,
      blank,
      calm,
      pass() {
        const t = performance.now();
        if (opening || t - turned < 70) return;
        turned = t;
        ctx.audio.play('page', { gain: 0.4, rate: 0.92 + Math.random() * 0.16, caption: ' ' });
      },
      rest() {
        stacks();
        tidy();
        if (opening) return;
        const v = visible();
        if (v.length) last = v[0].key;
        say(v);
        show();
      },
      edge(d) {
        hintAt(d < 0 ? 'This is the first page.' : 'This is the last page.');
      },
    });
    function stacks() {
      const n = turner.last,
        p = turner.at;
      left.style.setProperty('--n', n ? (p / n).toFixed(3) : 0);
      right.style.setProperty('--n', n ? (1 - p / n).toFixed(3) : 0);
      prev.disabled = p <= 0 || !list.hidden;
      next.disabled = p >= n || !list.hidden;
      where.replaceChildren(`${eggs.found.size} of ${CATALOG.length}`, h('span', { class: 'vh', text: ' secrets found' }));
    }
    let hintTimer = 0;
    /** A few words in the place of the title, for a moment: there they lie over nothing that somebody may be reading. */
    function hintAt(t) {
      const a = head.getBoundingClientRect(),
        n = nav.getBoundingClientRect();
      if (n.top < a.bottom) hint.style.setProperty('width', `${n.left - a.left - 10}px`);
      else hint.style.removeProperty('width');
      hint.textContent = t;
      head.classList.add('hinting');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => {
        head.classList.remove('hinting');
        hintTimer = setTimeout(() => hint.replaceChildren(), 300); // nobody who reads with their ears shall come across it later
      }, 3800);
    }
    let said = ''; // the pages somebody has been told about
    const keysOf = (v) => v.map((i) => i.key).join();
    function say(v) {
      if (keysOf(v) === said) return;
      said = keysOf(v);
      ui.announce(
        v
          .map((i) =>
            i.kind !== 'egg'
              ? `${NAMES[i.kind]}.`
              : i.found
                ? `${i.e.title}. The brand reads ${readsFor(ctx, i.e)}.`
                : `Not found yet. ${i.e.riddle}`,
          )
          .join(' '),
        'page',
      );
    }

    // ---- the iron: what is new is burned in before the visitor's eyes, one page after the other
    async function show() {
      for (const x of stagePages.querySelectorAll('.leaf-words')) {
        const more = x.scrollHeight > x.clientHeight + 4;
        x.classList.toggle('scrolls', more);
        if (more) x.tabIndex = 0;
      }
      if (busy) return;
      const token = (busy = {});
      let did = false;
      while (!dead && !turner.moving && !opening && list.hidden) {
        const item = visible().find((i) => i.kind === 'egg' && i.found && isNew(i.id));
        if (!item) break;
        await burn(item);
        did = true;
      }
      if (busy === token) busy = null;
      const n = did ? waiting().length : 0;
      if (n && !dead && !turner.moving)
        hintAt(n > 1 ? `${n} more pages are waiting for the iron.` : 'One more page is waiting for the iron.');
    }
    /** Somebody who taps the page has seen enough. */
    function skipper() {
      const from = performance.now(),
        q = { skip: false };
      const f = () => {
        if (performance.now() - from > 250) q.skip = true;
      };
      stagePages.addEventListener('click', f);
      q.end = () => stagePages.removeEventListener('click', f);
      return q;
    }
    const sizzle = (gain = 0.8) => ctx.audio.play('brand', { gain, caption: 'a hot iron on leather' });
    async function burn(item) {
      const q = artOf(item),
        leaves = [...stagePages.querySelectorAll('.leaf[data-new]')].filter((x) => x.dataset.key === item.key);
      await q.done;
      branded(item.id);
      if (dead || turner.moving || !q.leather || !q.el.isConnected) {
        q.leather?.('found');
        for (const x of leaves) x.removeAttribute('data-new');
        return;
      }
      const tap = skipper(),
        cut = () => dead || turner.moving || !q.el.isConnected || tap.skip;
      if (calm()) {
        sizzle(0.5);
        await q.leather('found');
        q.patch.animate?.([{ opacity: 0 }, { opacity: 1 }], 300);
      } else {
        await pause(240);
        if (cut()) q.leather('found');
        else
          await burnIn(q.patch, {
            mark: markOf(ctx, item.id),
            S: round(q.S * min(2, dpr)),
            css: q.S,
            seed: seedOf(ctx, item.id),
            margin: 0.2,
            cut,
            touch() {
              sizzle();
              stage.classList.add('thud');
              setTimeout(() => stage.classList.remove('thud'), 260);
              for (const x of leaves) x.dataset.new = 'hot';
            },
            base: () => q.leather('found'),
          });
      }
      tap.end();
      for (const x of leaves) x.removeAttribute('data-new');
      if (dead) return;
      ui.announce(`Branded: ${item.e.title}, ${readsFor(ctx, item.e)}. ${eggs.found.size} of ${CATALOG.length}.`);
      await pause(calm() ? 250 : 480);
    }

    // ---- a brand of one's own, when all forty-two are in the book
    function irons() {
      const letter = letterOf(ctx.owner?.firstName),
        group = h(
          'div',
          { class: 'leaf-irons', role: 'radiogroup', 'aria-label': 'Pick your iron' },
          STYLES.map((style) => {
            const b = ownBrand(style, letter),
              on = eggs.own?.style === style;
            return h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), 'aria-label': b.reads, title: b.reads, 'data-style': style, tabindex: on || (!eggs.own && style === STYLES[0]) ? '0' : '-1', onclick: () => pick(style, group) }, sign(b.strokes, 34, b.glyph), h('span', { class: 'iron-reads', text: b.reads })); // prettier-ignore
          }),
        );
      group.addEventListener('keydown', (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        e.stopPropagation();
        const b = [...group.children],
          i = b.indexOf(document.activeElement);
        b[(i + d + b.length) % b.length].focus();
      });
      return group;
    }
    async function pick(style, group) {
      const letter = letterOf(ctx.owner?.firstName),
        { reads } = ownBrand(style, letter);
      if (busy || turner.moving || eggs.own?.reads === reads) return;
      const token = (busy = {}),
        item = pages.at(-1),
        q = artOf(item);
      eggs.keepOwn(style, letter, reads);
      for (const b of group.children) {
        const on = b.dataset.style === style;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
      await q.done;
      const tap = skipper();
      if (calm() || !q.el.isConnected) {
        sizzle(0.5);
        await q.leather('found');
      } else {
        await q.leather('none'); // a fresh piece of hide
        await burnIn(q.patch, {
          mark: markOf(ctx, 'own'),
          S: round(q.S * min(2, dpr)),
          css: q.S,
          seed: hash(`own:${reads}`),
          margin: 0.22,
          smoky: 1.3,
          cut: () => dead || turner.moving || tap.skip,
          touch: () => sizzle(1),
          base: () => q.leather('found'),
        });
      }
      tap.end();
      if (busy === token) busy = null;
      if (dead) return;
      q.el.setAttribute('aria-label', aboutLast());
      if (q.title) q.title.textContent = lastTitle(ctx);
      const w = stagePages.querySelector('.leaf[data-kind="last"] .leaf-words');
      if (w) {
        const at = document.activeElement;
        w.replaceChildren(...words(ctx, item, per === 2).childNodes, group);
        if (group.contains(at)) at.focus({ preventScroll: true });
      }
      ui.announce(`Your brand is ${reads}. It goes on every card you send.`);
    }

    // ---- all brands at a glance
    function fillList() {
      const S = round(per === 1 ? 62 : 46),
        px = round(S * min(2.2, dpr));
      const cell = (e) => {
        const found = eggs.found.has(e.id),
          reads = readsFor(ctx, e),
          slot = h('span', { class: 'index-mark', 'data-id': e.id }, found ? null : sign(markOf(ctx, e.id).strokes, S));
        slot.style.setProperty('width', `${S}px`);
        slot.style.setProperty('height', `${S}px`);
        return h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: 'index-brand',
              'data-found': found,
              'data-new': isNew(e.id),
              'aria-label': found ? `${e.title}, ${reads}${isNew(e.id) ? ', new' : ''}` : `Not found yet: ${e.riddle}`,
              title: found ? e.title : null,
              onclick: () => {
                sheet(false);
                turnTo({ id: e.id });
              },
            },
            slot,
            h('span', { class: 'index-reads', 'aria-hidden': 'true', text: found ? reads : '\u00a0' }),
          ),
        );
      };
      list.replaceChildren(
        h(
          'p',
          { class: 'index-own' },
          pages
            .filter((p) => NAMES[p.kind])
            .map((p) =>
              h('button', {
                type: 'button',
                class: 'btn',
                text: NAMES[p.kind],
                onclick: () => {
                  sheet(false);
                  turnTo({ page: p.kind });
                },
              }),
            ),
        ),
        ...GROUPS.map((g) => {
          const these = CATALOG.filter((e) => e.group === g.id);
          return h(
            'section',
            {},
            h(
              'h3',
              {},
              h('span', { class: 'title', text: g.title }),
              ' ',
              h('span', { class: 'index-n', text: `${these.filter((e) => eggs.found.has(e.id)).length} of ${these.length}` }),
            ),
            h('ul', {}, these.map(cell)),
          );
        }),
      );
      (async () => {
        for (const slot of list.querySelectorAll('.index-brand[data-found] .index-mark')) {
          if (dead || !slot.isConnected) return;
          const { id } = slot.dataset,
            key = `${id}|${px}|${ctx.owner?.firstName}`;
          if (!small.has(key)) small.set(key, await coldBrand(markOf(ctx, id), px, { seed: seedOf(ctx, id), rim: 0.8, margin: 0.07 }));
          const c = canvas(px);
          pen(c).drawImage(small.get(key), 0, 0);
          slot.replaceChildren(c);
        }
      })().catch((e) => console.error('[book] index', e));
    }
    function sheet(on) {
      if (on === !list.hidden) return;
      list.hidden = !on;
      stage.inert = on;
      all.setAttribute('aria-pressed', String(on));
      wrap.toggleAttribute('data-list', on);
      stacks();
      ctx.audio.play('paper', { gain: 0.3, caption: ' ' });
      if (on) {
        fillList();
        list.querySelector('button')?.focus({ preventScroll: true });
      } else {
        if (list.contains(document.activeElement)) all.focus({ preventScroll: true });
        show();
      }
    }

    // ---- where to
    const spreadOf = (key) => {
      const i = pages.findIndex((p) => p.key === key || p.kind === key);
      return i < 0 ? 0 : floor(i / (per === 1 ? 2 : 1));
    };
    const wanted = (d) => (d?.id && byId[d.id] ? d.id : d?.page || waiting().at(-1) || last || 'owner'); // what was found last is what they want to see
    function turnTo(d) {
      soon(() => {
        turner.go(spreadOf(wanted(d)));
        if (!turner.moving) show();
      });
    }

    /** How large the pages may be: on most screens two secrets lie open, where there is little room one over both pages. */
    function measure() {
      slip.style.removeProperty('--room-for');
      const wide = innerWidth > innerHeight,
        most = wide ? max(min(480, innerWidth * 0.47), min(760, innerWidth - innerHeight * 0.82), min(304, innerWidth - 19)) : innerWidth,
        cs = getComputedStyle(slip),
        pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight),
        rim = 2 * (GAP.rim + GAP.stack),
        // on a phone the book may lie a little over the margin of the slip
        room = floor(min(wide ? most - pad : innerWidth - 14, wide ? 1e4 : 660) - rim),
        H = wrap.clientHeight - 2 * GAP.rim - 4,
        f = floor(min(room / 2, 324));
      per = f >= 236 && H >= 440 ? 1 : 2;
      gather();
      face = f;
      high = floor(min(H, f * (per === 1 ? 1.88 : ui.root.hasAttribute('data-large') ? 2.7 : wide ? 2.3 : 1.95)));
      // no taller than the book needs
      if (wide) {
        slip.style.setProperty('--book-w', `${2 * f + rim + pad}px`);
        if (H - high > 24) slip.style.setProperty('--room-for', `${slip.offsetHeight - H + high}px`);
      }
      const W = 2 * f + rim,
        T = high + 2 * GAP.rim;
      for (const [k, v] of [
        ['--f', `${f}px`],
        ['--h', `${high}px`],
        ['--rim', `${GAP.rim}px`],
        ['--stack', `${GAP.stack}px`],
        ['--patch', `${sizes().leather}px`],
      ])
        stage.style.setProperty(k, v);
      wrap.dataset.per = per;
      // a waxed thread along the edge of the leather, and the lace that holds the leaves
      const q = GAP.rim / 2 - 0.2,
        rect = (cls) => s('rect', { class: cls, x: q, y: q, width: W - 2 * q, height: T - 2 * q, rx: 6 });
      seam.setAttribute('viewBox', `0 0 ${W} ${T}`);
      seam.replaceChildren(rect('seam-groove'), rect('seam-thread'));
      const n = max(3, round(high / 46)),
        gap = high / n;
      lace.setAttribute('viewBox', `0 0 30 ${high}`);
      lace.replaceChildren(
        ...Array.from({ length: n }, (_, i) => {
          const y = gap * (i + 0.5),
            d = `M9 ${y - 5}L21 ${y + 5}M21 ${y - 5}L9 ${y + 5}`;
          return s('g', {}, [
            [9, -5],
            [21, -5],
            [9, 5],
            [21, 5],
          ].map(([x, k]) => s('circle', { cx: x, cy: y + k, r: 2.3 })), s('path', { d, class: 'lace-shadow' }), s('path', { d, class: 'lace-under' }), s('path', { d }), s('path', { d, class: 'lace-light' })); // prettier-ignore
        }),
      );
      turner.size({ w: f, spreads: Math.ceil(pages.length / (per === 1 ? 2 : 1)) });
    }
    let fitted = '';
    function refit() {
      if (dead || opening) return;
      const at = visible()[0]?.key || last;
      measure();
      const now = `${face}|${high}|${per}`;
      if (now === fitted) return;
      fitted = now;
      arts.clear();
      turner.jump(spreadOf(at));
      if (!list.hidden) fillList();
    }

    // ---- opening: the strap lets go, and the cover goes over to the left
    async function begin() {
      hides();
      await null; // the slip is hung up right after it has been built
      if (dead) return;
      measure();
      fitted = `${face}|${high}|${per}`;
      const at = spreadOf(wanted(data));
      turner.jump(at);
      if (!calm() && !still()) {
        stage.classList.add('opening', 'shut');
        const t0 = performance.now();
        const lay = (c) => {
          if (!c || dead) return;
          const own = canvas(c.width, c.height);
          pen(own).drawImage(c, 0, 0);
          own.className = 'lid-art';
          out.prepend(own);
        };
        const carved = carve((high + 2 * GAP.rim) / (face + GAP.rim + GAP.stack), per === 1 ? 500 : 374).then(lay),
          button = concho(round(46 * dpr)).then((c) => {
            c.className = 'strap-concho';
            strap.append(c);
          });
        await Promise.race([Promise.all([carved, button]), pause(1300)]);
        await pause(max(0, 520 - (performance.now() - t0)));
        if (dead) return;
        // long enough to read whose book it is
        await pause(420);
        if (dead) return;
        ctx.audio.play('paper.fold', { gain: 0.35, rate: 0.7, caption: ' ' });
        await strap
          .animate([{ transform: 'translateZ(8px) rotateY(0deg)' }, { transform: 'translateZ(8px) rotateY(168deg)' }], {
            duration: 380,
            easing: 'cubic-bezier(.5,.1,.5,1)',
            fill: 'forwards',
          })
          .finished.catch(() => {});
        if (dead) return;
        ctx.audio.play('page', { gain: 0.5, rate: 0.8, caption: 'a book is opened' });
        strap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
        const page = turner.open()[0];
        inside.append(page);
        stage.classList.remove('shut');
        await lid
          .animate([{ transform: 'translateZ(6px) rotateY(0deg)' }, { transform: 'translateZ(6px) rotateY(-180deg)' }], {
            duration: 900,
            easing: 'cubic-bezier(.45,.05,.3,1)',
            fill: 'forwards',
          })
          .finished.catch(() => {});
        if (dead) return;
        stage.classList.remove('opening');
        turner.jump(at);
      }
      lid.remove();
      strap.remove();
      opening = false;
      const v = visible();
      said = keysOf(v);
      if (v.length) last = v[0].key;
      stacks();
      refit(); // the room may have changed meanwhile
      if (wish) wish();
      else show();
    }
    begin().catch((e) => {
      console.error('[book]', e);
      opening = false;
      stage.classList.remove('opening', 'shut');
      lid.remove();
      strap.remove();
      show();
    });

    // ---- keys, wheel, news
    const keys = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
      if (!list.hidden) {
        if (e.key === 'Backspace') sheet(false);
        return;
      }
      const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 }[e.key];
      if (d) {
        e.preventDefault();
        soon(() => turner.step(d));
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        soon(() => turner.go(e.key === 'Home' ? 0 : turner.last));
      }
    };
    let rolled = 0,
      sum = 0;
    const wheel = (e) => {
      if (e.ctrlKey || !list.hidden || opening) return;
      const words = e.target.closest?.('.leaf-words');
      if (words && words.scrollHeight > words.clientHeight + 2 && abs(e.deltaY) > abs(e.deltaX)) return;
      e.preventDefault();
      const t = performance.now();
      if (t - rolled < 420) return;
      const by = abs(e.deltaX) > abs(e.deltaY) ? e.deltaX : e.deltaY;
      sum = sgn(sum) === sgn(by) ? sum + by : by;
      if (abs(sum) > 50) {
        turner.step(sgn(sum));
        sum = 0;
        rolled = t;
      }
    };
    slip.addEventListener('keydown', keys);
    stage.addEventListener('wheel', wheel, { passive: false });
    const renew = (everything = false) => {
      if (dead) return;
      gather();
      for (const [key, q] of arts) {
        const p = pages.find((x) => x.key === key);
        if (everything || !p || p.kind !== 'egg' || p.found !== q.item.found) arts.delete(key);
      }
      turner.size({ w: face, spreads: Math.ceil(pages.length / (per === 1 ? 2 : 1)) });
    };
    const soonFit = () => requestAnimationFrame(refit),
      room = new ResizeObserver(soonFit); // a toolbar that folds takes room too
    room.observe(wrap);
    const off = [
      () => room.disconnect(),
      bus.on('resize', soonFit),
      bus.on('egg:new', ({ id }) => {
        renew();
        if (opening) return;
        if (!list.hidden) {
          fillList();
          stacks();
          return;
        }
        const p = spreadOf(id);
        if (p === turner.at) turner.jump(p);
        else turner.go(p);
        stacks();
      }),
      bus.on('owner', () => {
        if (opening) return;
        renew(true);
        turner.jump(turner.at);
      }),
    ];
    open = {
      end() {
        if (dead) return;
        dead = true;
        turner.destroy();
        clearTimeout(hintTimer);
        for (const f of off) f?.();
        slip.removeEventListener('keydown', keys);
        for (const q of arts.values()) for (const c of q.el.querySelectorAll('canvas')) c.width = 0;
        arts.clear();
        open = null;
      },
    };
  }

  // While a page waits for the iron, a small ember glows on the book in the bar.
  const marked = () => {
    const i = ui.icon('book');
    i.append(s('circle', { cx: 26.2, cy: 6.2, r: 4.6, class: 'book-ember' }));
    return i;
  };
  ui.tool({ id: 'book', icon: () => (waiting().length ? marked() : 'book') });
  bus.on('egg:new', () => {
    ui.tool({ id: 'book' });
    setTimeout(() => (window.requestIdleCallback || setTimeout)(warm), 2500);
  });

  ui.define('book', {
    title: 'Brand Book',
    tall: true,
    className: 'book',
    build,
    onClose() {
      open?.end();
    },
  });
}
