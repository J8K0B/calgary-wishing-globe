import { h, ja, kern, s } from '../dom.js';
import { CATALOG, GROUPS, byId } from '../../eggs/catalog.js';
import { createFold } from './fold.js';
import { weave } from './brocade.js';
import { describe, legend, listPages, opened, tie, whenFound, words } from './pages.js';
import { blind, brush, clean, ownerArt, redThread, seals, vow } from './art.js';
import { blindJob, pen, stampJob, stampOf, toCanvas } from './seal.js';
import { MARGIN, stampDown } from './stamp.js';
import { work } from './work.js';
import { BOOK, GLYPHS, GROUP_SEAL } from './words.js';
import './book.css';

// The stamp book (御朱印帳, goshuinchō): the folding book in which pilgrims collect the brushed pages and red seals of the
// places they have been. One page for each secret, and a few of its owner's own.
//
//   ctx.ui.open('book')                 where it was last closed, or at the first page that has not been stamped yet
//   ctx.ui.open('book', { id })         at that secret            { page: 'owner' | 'threads' | 'fortune' | 'vow' }
// It opens from the right, as books in Japan do. Mechanics are in fold.js, words in pages.js, pictures in art.js.
const GAP = { rim: 7, stack: 8 },
  BLIND = 'blind';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function installBook(ctx) {
  const { bus, eggs, ui } = ctx,
    fresh = eggs.fresh || new Set();
  const small = new Map(); // the stamps of the index, once they have been drawn
  let last = null,
    open = null; // key of the page it was closed at; the book while it is open
  const isNew = (id) => fresh.has(id) && eggs.found.has(id),
    waiting = () => [...fresh].filter(isNew);
  const press = (id) => {
    eggs.stamped?.(id);
    fresh.delete(id);
    if (!waiting().length) ui.tool({ id: 'book' });
  };

  function build(el, data, api) {
    open?.end();
    const slip = api.el,
      calm = () => ctx.calm;
    let pages = listPages(ctx),
      k = 1,
      face = 0,
      high = 0,
      per = 1,
      dead = false,
      turn = 0,
      writing = null,
      opening = true,
      wish = null;
    const dpr = Math.min(2.5, Math.max(1.5, devicePixelRatio || 1)),
      arts = new Map(); // key -> { el, a, b, done }
    slip.dataset.book = '';

    // ---- the book as an object
    const pagesEl = h('div', {
      class: 'book-pages',
      role: 'group',
      'aria-roledescription': 'folding book',
      'aria-label': 'Pages',
      'data-noswipe': true,
    });
    const right = h('i', { class: 'book-stack', 'data-side': 'r' }),
      left = h('i', { class: 'book-stack', 'data-side': 'l' }),
      board = h('div', { class: 'book-board', 'aria-hidden': 'true' }, right, left);
    const lid = h(
      'div',
      { class: 'book-lid', 'aria-hidden': 'true' },
      h('div', { class: 'lid-out' }, h('span', { class: 'lid-name ja', lang: 'ja', text: BOOK.text })),
      h('div', { class: 'lid-in' }),
    );
    const stage = h('div', { class: 'book-stage' }, board, pagesEl, lid);
    const button = (name, label, act) =>
      h('button', { class: 'book-key', type: 'button', 'data-key': name, 'aria-label': label, title: label, onclick: act });
    // while the cover is still going over, the last wish is kept
    const soon = (f) => {
      if (opening) wish = f;
      else f();
    };
    const next = button('left', 'Next page, to the left', () => soon(() => fold.step(1))),
      prev = button('right', 'Previous page, to the right', () => soon(() => fold.step(-1))),
      all = button('index', 'All secrets at a glance', () => sheet(list.hidden));
    next.append(ui.icon('next', 24));
    prev.append(ui.icon('next', 24));
    all.append(...[0, 1, 2, 3, 4, 5].map(() => h('i')));
    const where = h('span', { class: 'book-where' }),
      nav = h('div', { class: 'book-nav', role: 'group', 'aria-label': 'Turn the pages' }, all, next, where, prev),
      list = h('div', { class: 'book-index', hidden: true, 'data-noswipe': true });
    const hint = h('p', { class: 'book-hint', role: 'status' }),
      wrap = h('div', { class: 'book-wrap' }, stage, list);
    el.append(wrap, nav);
    const head = slip.querySelector('.slip-head');
    head.classList.remove('hinting');
    head.querySelector('.book-hint')?.remove();
    head.append(hint);

    // ---- pictures
    const size = () => (per === 2 ? { w: face, h: high, k: dpr } : { w: face, h: Math.round(Math.max(high * 0.5, high - 274)), k: dpr });
    function art(item) {
      let q = arts.get(item.key);
      if (q) return q;
      const a = h('canvas'),
        b = h('canvas'),
        box = h('div', { class: 'leaf-art', role: 'img', 'aria-label': describe(ctx, item) }, a, b);
      q = { el: box, a, b, item, done: null };
      arts.set(item.key, q);
      q.done = paint(q).catch((e) => {
        if (!dead) console.error(`[book] ${item.key}`, e);
      });
      return q;
    }
    async function paint(q) {
      const { item, a, b } = q,
        o = size(),
        date = item.kind === 'egg' ? whenFound(ctx, item.id) : null;
      await ready;
      if (dead) return;
      q.size = o;
      if (item.kind === 'owner') {
        const own = ctx.owner || {};
        await ownerArt(b, { name: own.firstName || '福', since: own.since }, o);
        clean(a, o);
        return;
      }
      if (item.kind === 'vow') {
        await vow(a, ctx.eggs.found.size >= CATALOG.length, ctx.clock.now(), o);
        return;
      }
      if (item.kind === 'egg' && (!item.found || isNew(item.id))) {
        await blind(a, item.id, o);
        a.classList.add(BLIND);
        clean(b, o);
        if (!item.found) return;
      }
      if (item.kind === 'threads') {
        const n = opened(ctx).length;
        if (!n) {
          await blind(a, 'threads', o);
          clean(b, o);
          redThread(b, 0, o);
          return;
        }
      }
      const text = item.kind === 'fortune' ? (item.fortune.rank || '').match(/[\u4e00-\u9fff]+/)?.[0]?.slice(0, 2) : undefined,
        id = item.kind === 'egg' ? item.id : item.kind;
      const [s, t] = await Promise.all([
        seals(id, o, text),
        brush(id, item.kind === 'threads' ? null : (date ?? ctx.clock.now()), o, text),
      ]);
      if (dead) return;
      q.seals = s;
      q.brush = t;
      if (item.kind === 'egg' && isNew(item.id)) return; // the stamp has yet to come down
      a.classList.remove(BLIND);
      s.lay(a);
      t.lay(b);
      if (item.kind === 'threads') redThread(b, opened(ctx).length, o);
    }
    /** Pictures far from the open page are let go. */
    function tidy() {
      if (arts.size <= 10) return;
      const near = new Set();
      for (let i = ((fold.first - 1) * 2) / per; i < ((fold.first + fold.view + 1) * 2) / per; i++) near.add(pages[i]?.key);
      for (const [key, q] of arts)
        if (!near.has(key) && !q.el.isConnected) {
          q.a.width = q.b.width = 0;
          arts.delete(key);
        }
    }

    // ---- pages
    function leaf(item, part) {
      const el = h(part === 'art' ? 'div' : 'article', {
        class: 'leaf',
        'data-part': part,
        'data-kind': item?.kind || 'blank',
        'data-found': item?.found,
        'data-new': !!item?.id && isNew(item.id),
        'aria-hidden': item ? null : 'true',
      });
      if (!item) return el;
      if (part !== 'words') el.append(art(item).el);
      if (part !== 'art') {
        const w = words(ctx, item, per === 2),
          title = w.querySelector('h3[id]');
        if (title) el.setAttribute('aria-labelledby', title.id);
        el.append(w);
      }
      return el;
    }
    const make = (pair) =>
      per === 2
        ? [leaf(pages[pair], 'art'), leaf(pages[pair], 'words')]
        : [leaf(pages[pair * 2], 'both'), leaf(pages[pair * 2 + 1], 'both')];
    const visible = () => {
      const i = fold.first * (2 / per);
      return pages.slice(i, i + (fold.view * 2) / per).filter(Boolean);
    };
    const fold = createFold({
      stage: pagesEl,
      make,
      calm,
      pass() {
        if (opening) return;
        const t = performance.now();
        if (t - turn < 70) return;
        turn = t;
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
        hintAt(d < 0 ? 'This is the first page. The book goes on to the left.' : 'This is the last page.');
      },
    });
    function stacks() {
      const n = fold.last,
        p = fold.first;
      right.style.setProperty('--n', n ? (p / n).toFixed(3) : 0);
      left.style.setProperty('--n', n ? (1 - p / n).toFixed(3) : 0);
      prev.disabled = p <= 0;
      next.disabled = p >= n;
      where.replaceChildren(`${ctx.eggs.found.size} of ${CATALOG.length}`, h('span', { class: 'vh', text: ' secrets found' }));
    }
    let hintTimer = 0;
    /** A few words in the place of the title, for a moment: there they lie over nothing that somebody may be reading. */
    function hintAt(t) {
      const a = head.getBoundingClientRect(),
        n = nav.getBoundingClientRect();
      hint.style.width = n.top < a.bottom ? `${n.left - a.left - 10}px` : '';
      hint.textContent = t;
      head.classList.add('hinting');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => head.classList.remove('hinting'), 3800);
    }
    let first = true;
    function say(v) {
      if (first) {
        first = false;
        return;
      }
      ui.announce(
        v
          .map((i) =>
            i.kind === 'egg'
              ? i.found
                ? `${i.e.title}.`
                : `Not found yet. ${i.e.riddle}`
              : { owner: 'The first page.', threads: 'Threads.', fortune: 'Today’s fortune.', vow: 'The last page.' }[i.kind],
          )
          .join(' '),
        'page',
      );
    }

    // ---- pressing: what is new is stamped before the visitor's eyes, one page after the other
    async function show() {
      for (const x of pagesEl.querySelectorAll('.leaf-threads')) tie(x);
      for (const x of pagesEl.querySelectorAll('.leaf-words')) {
        const more = x.scrollHeight > x.clientHeight + 4;
        x.classList.toggle('scrolls', more);
        if (more) x.tabIndex = 0;
      }
      if (writing) return;
      const token = (writing = {});
      let did = false;
      while (!dead && !fold.moving && !opening && list.hidden) {
        const item = visible().find((i) => i.kind === 'egg' && i.found && isNew(i.id));
        if (!item) break;
        await stampPage(item);
        did = true;
      }
      if (writing === token) writing = null;
      const n = did ? waiting().length : 0;
      if (n && !dead && !fold.moving)
        hintAt(n > 1 ? `${n} more pages are waiting for their stamps.` : 'One more page is waiting for its stamp.');
    }
    async function stampPage(item) {
      const q = art(item),
        leaves = () =>
          [...pagesEl.querySelectorAll('.leaf[data-new]')].filter(
            (x) => x.contains(q.el) || (per === 2 && x.previousElementSibling?.contains(q.el)) || x.dataset.id === item.id,
          );
      await q.done;
      if (dead || fold.moving || !q.seals || !q.el.isConnected) {
        if (!q.seals) press(item.id);
        return;
      }
      const o = q.size,
        cut = () => dead || fold.moving || !q.el.isConnected || skip,
        all = leaves();
      let skip = false;
      const tap = () => {
        skip = true;
      };
      const from = performance.now();
      const listen = (e) => {
        if (performance.now() - from > 250) tap(e);
      };
      pagesEl.addEventListener('click', listen);
      press(item.id);
      await pause(calm() ? 60 : 260);
      if (!cut() && !calm()) {
        const over = h('canvas', { class: 'book-hand', 'aria-hidden': 'true' });
        over.style.setProperty('--m', `${MARGIN}px`);
        over.style.setProperty('width', `${o.w + MARGIN * 2}px`);
        over.style.setProperty('height', `${o.h + MARGIN * 2}px`);
        q.el.append(over);
        const down = (n, gain) => {
          q.a.classList.remove(BLIND);
          q.seals.lay(q.a, n);
          ctx.audio.play('stamp', { gain, rate: n === 1 ? 1 : 1.25, caption: n === 1 ? 'a wooden stamp comes down' : ' ' });
        };
        await stampDown(
          over,
          { ...q.seals.q.main, seed: q.seals.q.main.seed },
          {
            ...o,
            cut,
            touch() {
              q.a.classList.add('wet');
              down(1, 0.75);
              stage.classList.add('thud');
              setTimeout(() => stage.classList.remove('thud'), 260);
            },
          },
        );
        over.remove();
        for (const n of [2, 3])
          if (!cut()) {
            down(n, 0.35);
            await pause(190);
          }
        q.a.classList.add('drying');
        q.a.classList.remove('wet');
        if (!cut())
          await new Promise((ok) => {
            const n = [...q.brush.q.brush.text].length,
              speed = 1000 / 460;
            let t0 = 0,
              at = -1;
            const go = (t) => {
              t0 ||= t;
              const u = ((t - t0) / 1000) * speed;
              if (cut() || u > n + 1.4) {
                ok();
                return;
              }
              const i = Math.floor(u);
              if (i !== at && i <= n) {
                at = i;
                ctx.audio.play('brush', { gain: i === n ? 0.25 : 0.45, rate: 0.92 + i * 0.07, caption: ' ' });
              }
              q.brush.grow(q.b, u);
              requestAnimationFrame(go);
            };
            requestAnimationFrame(go);
          });
      }
      pagesEl.removeEventListener('click', listen);
      if (dead) return;
      q.a.classList.remove(BLIND, 'wet');
      q.seals.lay(q.a, 3);
      q.brush.lay(q.b);
      if (calm()) q.el.animate?.([{ opacity: 0 }, { opacity: 1 }], 300);
      for (const x of all) x.removeAttribute('data-new');
      if (calm()) ctx.audio.play('stamp', { gain: 0.5, caption: 'a wooden stamp comes down' });
      ui.announce(`Stamped: ${item.e.title}. ${ctx.eggs.found.size} of ${CATALOG.length}.`);
      await pause(calm() ? 250 : 520);
    }

    // ---- all secrets at a glance
    function fillList() {
      const S = Math.round((k > 1 ? 62 : 49) * Math.min(2.2, dpr)),
        grid = GROUPS.map((g) => {
          const these = CATALOG.filter((e) => e.group === g.id),
            n = these.filter((e) => ctx.eggs.found.has(e.id)).length,
            w = GROUP_SEAL[g.id];
          return h(
            'section',
            {},
            h(
              'h3',
              {},
              h('span', { class: 'title', text: g.title }),
              h('span', { class: 'index-jp' }, ja(w.text, w.reading), `, ${w.meaning}`),
              h('span', { class: 'index-n', text: `${n} of ${these.length}` }),
            ),
            h(
              'ul',
              {},
              these.map((e) => {
                const found = ctx.eggs.found.has(e.id),
                  cv = h('canvas', { width: S, height: S, 'aria-hidden': 'true' });
                cv.dataset.id = e.id;
                return h(
                  'li',
                  {},
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'index-stamp',
                      'data-found': found,
                      'data-new': isNew(e.id),
                      'aria-label': found ? `${e.title}, found ${isNew(e.id) ? 'just now' : 'already'}` : `Not found yet: ${e.riddle}`,
                      title: found ? e.title : null,
                      onclick: () => {
                        sheet(false);
                        turnTo({ id: e.id });
                      },
                    },
                    cv,
                  ),
                );
              }),
            ),
          );
        });
      const own = ['owner', 'threads', 'fortune', 'vow'].filter((x) => pages.some((p) => p.kind === x)),
        names = { owner: 'First page', threads: 'Threads', fortune: 'Today’s fortune', vow: 'Last page' };
      list.replaceChildren(
        h(
          'p',
          { class: 'index-own' },
          own.map((x) =>
            h('button', {
              type: 'button',
              class: 'btn',
              text: names[x],
              onclick: () => {
                sheet(false);
                turnTo({ page: x });
              },
            }),
          ),
        ),
        ...grid,
        legend(),
      );
      for (const t of list.querySelectorAll('.title')) kern(t);
      (async () => {
        await ready;
        for (const cv of list.querySelectorAll('canvas')) {
          if (dead || !cv.isConnected) return;
          const e = byId[cv.dataset.id],
            stamp = stampOf(e),
            found = eggs.found.has(e.id),
            key = `${e.id}|${found}|${S}`;
          if (!small.has(key)) small.set(key, toCanvas(await work(found ? stampJob({ ...stamp, S }) : blindJob({ ...stamp, S })), S));
          pen(cv).drawImage(small.get(key), 0, 0);
          cv.classList.add('in');
        }
      })().catch((e) => console.error('[book] index', e));
    }
    function sheet(on) {
      if (on === !list.hidden) return;
      list.hidden = !on;
      stage.inert = on;
      all.setAttribute('aria-pressed', String(on));
      wrap.toggleAttribute('data-list', on);
      next.disabled = on || fold.first >= fold.last;
      prev.disabled = on || fold.first <= 0;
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
    const pairOf = (key) => {
        const i = pages.findIndex((p) => p.key === key || p.kind === key);
        return i < 0 ? 0 : Math.floor(i / (per === 2 ? 1 : 2));
      },
      snap = (p) => Math.min(fold.last, p);
    const wanted = (d) => (d?.id && byId[d.id] ? d.id : d?.page || waiting().at(-1) || last || 'owner'); // what was found last is what they want to see
    function turnTo(d) {
      soon(() => {
        fold.go(snap(pairOf(wanted(d))));
        if (!fold.moving) show();
      });
    }

    /** How large the pages may be: two on most screens, four on very wide ones, on small ones one secret spread over both. */
    function measure() {
      slip.style.removeProperty('--room-for');
      const wide = innerWidth > innerHeight,
        max = wide
          ? Math.max(Math.min(480, innerWidth * 0.47), Math.min(1344, innerWidth - innerHeight * 0.82), Math.min(304, innerWidth - 19))
          : innerWidth,
        cs = getComputedStyle(slip),
        pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight),
        rim = 2 * (GAP.rim + GAP.stack),
        H = wrap.clientHeight - 2 * GAP.rim;
      const room = Math.floor(Math.min(max - pad, wide ? 1e4 : 660) - rim),
        v = wide && room >= 4 * 262 && H > 470 ? 2 : 1,
        f = Math.floor(Math.min(room / (2 * v), v === 2 ? 320 : 330));
      per = f >= 236 && H >= 440 ? 1 : 2;
      face = f;
      high = Math.floor(Math.min(H, f * (per === 1 ? 2.25 : ui.root.hasAttribute('data-large') ? 2.7 : wide ? 2.3 : 1.95)));
      k = v;
      // no taller than the book needs
      if (wide) {
        slip.style.setProperty('--book-w', `${2 * v * f + rim + pad}px`);
        if (H - high > 24) slip.style.setProperty('--room-for', `${slip.offsetHeight - H + high}px`);
      }
      stage.style.setProperty('--w', `${2 * v * f}px`);
      stage.style.setProperty('--f', `${f}px`);
      stage.style.setProperty('--h', `${high}px`);
      wrap.dataset.per = per;
      wrap.dataset.view = v;
      stage.style.setProperty('--art', `${size().h}px`);
      fold.size({ face, pairs: v, total: Math.ceil(pages.length / (per === 2 ? 1 : 2)) });
    }
    let was = '';
    function refit() {
      if (dead) return;
      const at = visible()[0]?.key || last,
        before = `${face}|${high}|${per}|${k}`;
      measure();
      if (`${face}|${high}|${per}|${k}` === before && was) return;
      was = 'x';
      arts.clear();
      fold.jump(snap(pairOf(at)));
    }

    // ---- opening: the cover goes over to the right, and what is behind it unfolds
    const ready = ctx.ink.loadGlyphs(GLYPHS + CATALOG.map((e) => e.seal + e.jp).join('') + (ctx.owner?.firstName || ''), ['Sancreek']);
    async function begin() {
      await weave();
      if (dead) return;
      measure();
      was = 'x';
      const at = snap(pairOf(wanted(data)));
      fold.jump(at);
      if (!calm()) {
        stage.classList.add('opening');
        lid.style.setProperty('left', `${(2 * k - 1) * face + GAP.rim + GAP.stack}px`);
        const ms = 860;
        if (k > 1) {
          const t0 = performance.now();
          const grow = (t) => {
            const u = Math.min(1, Math.max(0, (t - t0 - 300) / 700));
            if (dead) return;
            board.style.setProperty('--open', (1 - (u * u * (3 - 2 * u) + 1) / 2).toFixed(4));
            fold.spread(1 + u * u * (3 - 2 * u));
            if (u < 1) requestAnimationFrame(grow);
          };
          fold.spread(1);
          board.style.setProperty('--open', 0.5);
          requestAnimationFrame(grow);
        }
        await pause(140);
        if (dead) return;
        ctx.audio.play('page', { gain: 0.5, rate: 0.8, caption: 'a book is opened' });
        const m = lid.animate(
          [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(-150deg)', offset: 0.22 }, { transform: 'rotateY(0deg)' }],
          { duration: ms, easing: 'cubic-bezier(.5,.02,.3,1)', fill: 'forwards' },
        );
        await m.finished.catch(() => {});
        if (dead) return;
        await pause(k > 1 ? 150 : 0);
        board.style.removeProperty('--open');
        fold.jump(at);
        stage.classList.remove('opening');
        stage.classList.add('opened');
        setTimeout(() => stage.classList.remove('opened'), 500);
      }
      lid.remove();
      opening = false;
      first = true;
      const v = visible();
      if (v.length) last = v[0].key;
      stacks();
      if (wish) wish();
      else show();
    }
    begin().catch((e) => {
      console.error('[book]', e);
      opening = false;
      stage.classList.remove('opening');
      lid.remove();
    });

    // ---- keys, wheel, news
    const keys = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
      if (!list.hidden) {
        if (e.key === 'Backspace') sheet(false);
        return;
      }
      const d = { ArrowLeft: 1, ArrowRight: -1, PageDown: 1, PageUp: -1 }[e.key];
      if (d) {
        e.preventDefault();
        soon(() => fold.step(d));
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        soon(() => fold.go(e.key === 'Home' ? 0 : fold.last));
      }
    };
    let turned = 0,
      sum = 0;
    const wheel = (e) => {
      if (e.ctrlKey || !list.hidden || opening) return;
      const box = e.target.closest?.('.leaf-words');
      if (box && box.scrollHeight > box.clientHeight + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return;
      e.preventDefault();
      const t = performance.now();
      if (t - turned < 420) return;
      const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY;
      sum = Math.sign(sum) === Math.sign(by) ? sum + by : by;
      if (Math.abs(sum) > 50) {
        fold.step(Math.sign(sum));
        sum = 0;
        turned = t;
      }
    };
    slip.addEventListener('keydown', keys);
    stage.addEventListener('wheel', wheel, { passive: false });
    const renew = () => {
      if (dead) return;
      pages = listPages(ctx);
      for (const [key, q] of arts) {
        const now = pages.find((p) => p.key === key);
        if (!now || (now.kind === 'egg' && now.found !== q.item.found) || now.kind !== 'egg') arts.delete(key);
      }
    };
    const off = [
      bus.on('resize', () => requestAnimationFrame(refit)),
      bus.on('egg:new', ({ id }) => {
        renew();
        if (!list.hidden) {
          fillList();
          stacks();
          return;
        }
        const p = snap(pairOf(id));
        if (opening) return;
        if (p === fold.first) fold.jump(p);
        else fold.go(p);
        stacks();
      }),
      bus.on('notices', () => {
        if (opening) return;
        renew();
        if (visible().some((i) => i.kind !== 'egg')) fold.jump(fold.first);
      }),
    ];
    open = {
      end() {
        if (dead) return;
        dead = true;
        fold.destroy();
        clearTimeout(hintTimer);
        for (const f of off) f?.();
        slip.removeEventListener('keydown', keys);
        for (const q of arts.values()) q.a.width = q.b.width = 0;
        arts.clear();
        open = null;
      },
    };
  }

  // While a page waits for its stamp, a bead of gold hangs on the book in the bar.
  const marked = () => {
    const i = ui.icon('book');
    i.append(s('circle', { cx: 26.2, cy: 6.2, r: 4.6, class: 'book-bead' }));
    return i;
  };
  ui.tool({ id: 'book', icon: () => (waiting().length ? marked() : 'book') });
  bus.on('egg:new', () => ui.tool({ id: 'book' }));

  ui.define('book', {
    title: 'Stamp book',
    jp: BOOK.text,
    reading: BOOK.reading,
    tall: true,
    className: 'book',
    build,
    onClose() {
      open?.end();
    },
  });
}
