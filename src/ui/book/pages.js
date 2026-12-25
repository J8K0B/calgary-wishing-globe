import { h, s, ja, bdi, kern } from '../dom.js';
import { whenText } from '../when.js';
import { CATALOG, GROUPS } from '../../eggs/catalog.js';
import { hashString, makeRng } from '../../core/random.js';
import { FORTUNE, HOUSE, NAMED, ON_SEAL, REWARDS, SEEN, THREADS, VOW } from './words.js';

// What is written in the book. Every page has a picture (drawn by art.js) and words; on a wide screen both share one page,
// on a phone they face each other. All words are text in the document, the pictures carry a description.
const SHAPE_WORDS = {
  round: 'a circle',
  gourd: 'a gourd',
  square: 'a square',
  cloud: 'a cloud',
  coin: 'a coin with a hole',
  fan: 'an open fan',
  hexagon: 'a hexagon',
  blossom: 'a blossom',
  bell: 'a bell',
  hat: 'a hat',
  flame: 'a flame',
  leaf: 'a leaf',
  lantern: 'a lantern',
  flake: 'a snowflake',
  umbrella: 'an umbrella',
  whirl: 'a whirl',
  ball: 'a ball',
  bamboo: 'a stalk of bamboo',
  star: 'a star',
  sail: 'a sail',
  bowl: 'a bowl',
  ghost: 'a little ghost',
};
// the day stays with its month
const long = (ms) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(ms).replace(' ', '\u00a0');
const some = (n, one, many = `${one}s`) => `${n === 1 ? 'one' : n} ${n === 1 ? one : many}`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);

/** The pages in order. */
export function listPages(ctx) {
  const f = ctx.memory.get('fortune'),
    day = ctx.clock.dayKey(),
    out = [
      { kind: 'owner', key: 'owner' },
      { kind: 'threads', key: 'threads' },
    ];
  if (f && f.day === day && (f.text || f.rank)) out.push({ kind: 'fortune', key: 'fortune', fortune: f });
  for (const e of CATALOG) out.push({ kind: 'egg', key: e.id, id: e.id, e, found: ctx.eggs.found.has(e.id) });
  out.push({ kind: 'vow', key: 'vow' });
  return out;
}
export const whenFound = (ctx, id) => ctx.eggs.when?.get(id) ?? ctx.clock.now();
const groupOf = (e) => GROUPS.find((g) => g.id === e.group);

/** One sentence for the picture of a page. */
export function describe(ctx, item) {
  if (item.kind === 'egg') {
    const e = item.e,
      [reading, meaning] = ON_SEAL[e.id];
    return item.found
      ? `Brushed over red seals: ${e.seal}, ${reading}, ${meaning}. Dated ${long(whenFound(ctx, e.id))}.`
      : `An empty page. A stamp in the shape of ${SHAPE_WORDS[e.shape] || 'a seal'} has left its mark in the paper, without ink.`;
  }
  if (item.kind === 'owner') return `The name ${ctx.owner?.firstName || ''} by brush, with a red name seal.`;
  if (item.kind === 'threads')
    return `${THREADS.brush.text}, ${THREADS.brush.reading}, ${THREADS.brush.meaning}, by brush over a red seal, tied round with red thread.`;
  if (item.kind === 'fortune') return `Today’s fortune by brush, over a red seal of the fortune box.`;
  return ctx.eggs.found.size >= CATALOG.length
    ? `${VOW.text}, ${VOW.reading}, ${VOW.meaning}: in gold over the largest seal in the book.`
    : 'An empty place for one last, large, round stamp.';
}

/** The words of a page. small: there is only half a page for them. */
export function words(ctx, item, small = false) {
  const box = h('div', { class: 'leaf-words' });
  box.append(...{ owner, threads, fortune, egg, vow }[item.kind](ctx, item, small).flat(3).filter(Boolean));
  return box;
}

const SHORT = { sheep: 'Sheep', shrine: 'Shrine', yokai: 'Yokai', legend: 'Legends', glass: 'The globe' };
function egg(ctx, { e, found }, small) {
  const g = groupOf(e),
    all = CATALOG.filter((x) => x.group === e.group),
    no = h('p', { class: 'leaf-no', text: `${small ? SHORT[g.id] : g.title}, ${all.indexOf(e) + 1} of ${all.length}` });
  if (!found) return [no, h('p', { class: 'leaf-riddle', text: e.riddle }), h('p', { class: 'leaf-foot', text: 'Not found yet.' })];
  const [reading, meaning] = ON_SEAL[e.id],
    same = !NAMED[e.id]; // one word, at most in two spellings
  return [
    no,
    kern(h('h3', { class: 'title leaf-title', id: `leaf-${e.id}`, text: e.title })),
    h('p', { class: 'leaf-name' }, ja(e.jp, e.reading), h('span', { text: `, ${same ? meaning : NAMED[e.id]}` })),
    h('p', { class: 'leaf-story', text: e.story }),
    h(
      'p',
      { class: 'leaf-foot' },
      same ? null : ['Written on the page: ', ja(e.seal, reading), `, ${meaning}. `],
      `Found on ${long(whenFound(ctx, e.id))}.`,
    ),
  ];
}

function owner(ctx, item, small) {
  const o = ctx.owner || {},
    mine = o.mine !== false,
    m = ctx.memory,
    v = ctx.visits || {},
    n = mine ? ctx.eggs.found.size : (o.stampCount ?? 0),
    coins = Number(m.get('coins', 0)) || 0;
  const row = (k, ...d) => h('div', {}, h('dt', { text: k }), h('dd', {}, d)),
    brief = (ms) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(ms),
    out = [
      h('p', { class: 'leaf-no', text: mine ? 'This book belongs to' : 'You are looking into the book of' }),
      h('h3', { class: 'title leaf-title' }, bdi(o.firstName || 'you')),
    ];
  const since = o.since ? new Date(o.since) : null;
  out.push(
    h(
      'dl',
      { class: 'leaf-list' },
      since && !Number.isNaN(+since) ? row(small ? 'Since' : 'First visit', (small ? brief : long)(+since)) : null,
      row('Found', `${n} of ${CATALOG.length}`),
      mine && v.count
        ? row(
            'Visits',
            String(v.count),
            v.streak > 1 && !small ? h('span', { class: 'leaf-more', text: `, ${v.streak} days in a row` }) : null,
          )
        : null,
      mine && v.streak > 1 && small ? row('In a row', `${v.streak} days`) : null,
      mine && coins ? row('Coins given', String(coins)) : null,
    ),
  );
  if (!mine) {
    const here = ctx.eggs.found.size;
    out.push(
      h('p', {
        class: 'leaf-foot',
        text: here
          ? `What you have found yourself today, ${some(here, 'secret')}, is stamped on the pages that follow, until you leave.`
          : 'Secrets you find while you look around are stamped on the pages that follow, until you leave.',
      }),
    );
    return out;
  }
  const got = earned(ctx);
  if (got.length)
    out.push(
      h('p', { class: 'leaf-sub', text: 'For coming back' }),
      h(
        'ul',
        { class: 'leaf-gifts' },
        got.map((g) => h('li', {}, h('span', { class: 'gift', 'data-gift': g.id, 'aria-hidden': 'true' }), h('span', { text: g.name }))),
      ),
    );
  out.push(
    h('p', {
      class: 'leaf-foot',
      text: ctx.visitor?.guest
        ? 'You are a guest: this book is forgotten when the tab is closed.'
        : 'As in Japan, the next page lies to the left.',
    }),
  );
  return out;
}
/** What is written on every page beside its own characters. */
export const legend = () =>
  h(
    'p',
    { class: 'index-legend' },
    'Above the date of each page: ',
    ja(SEEN.shrine.text, SEEN.shrine.reading),
    `, ${SEEN.shrine.meaning}, or `,
    ja(SEEN.other.text, SEEN.other.reading),
    `, ${SEEN.other.meaning}. The small square seal: `,
    ja(HOUSE.text, HOUSE.reading),
    `, ${HOUSE.meaning}.`,
  );
/** What days in a row have brought, from ctx.memory 'rewards': a list of ids (or of { id }), or an object with ids as keys. */
export function earned(ctx) {
  const m = ctx.memory.get('rewards'),
    ids = new Set((Array.isArray(m) ? m : Object.keys(m || {}).filter((k) => m[k])).map((x) => (typeof x === 'object' ? x?.id : x)));
  return REWARDS.filter((g) => ids.has(g.id) || ids.has(g.days) || ids.has(String(g.days)));
}

/** Notices that have been opened, newest first. */
export const opened = (ctx) =>
  (ctx.me?.notices || []).filter((n) => n.seenAt).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
function threads(ctx) {
  const all = opened(ctx),
    waiting = (ctx.me?.notices || []).some((n) => !n.seenAt),
    head = [
      h('p', { class: 'leaf-no' }, ja(THREADS.brush.text, THREADS.brush.reading), `, ${THREADS.brush.meaning}`),
      h('h3', { class: 'title leaf-title', text: 'Threads' }),
    ];
  if (!all.length)
    return [
      ...head,
      h('p', {
        class: 'leaf-story',
        text: waiting
          ? 'A note is waiting for you at the shrine. Once you have read it, its thread is tied in here.'
          : ctx.clock.turned
            ? 'No wish has met yours yet. New ones are hung up every day, and a thread can be tied at any time.'
            : 'When two people wish for the same thing, or for each other, a red thread is tied between their plaques.',
      }),
      ctx.clock.turned || waiting
        ? null
        : h('p', {
            class: 'leaf-foot',
            text: `${whenText(ctx.clock).replace(/,$/, '')}, everyone learns whose wish met their own. Come back then.`,
          }),
    ];
  return [
    ...head,
    h(
      'ul',
      { class: 'leaf-threads' },
      all.map((n) =>
        h(
          'li',
          { 'data-kind': n.kind },
          h('p', { dir: 'auto', text: n.text }),
          h('p', { class: 'leaf-foot', text: long(new Date(n.createdAt)) }),
        ),
      ),
    ),
  ];
}
/** Red thread from one note to the next, with a bow at each. Drawn when the list has its size. */
export function tie(ul) {
  if (!ul.isConnected || ul.querySelector('svg')) return;
  const li = [...ul.children],
    H = ul.scrollHeight,
    r = makeRng(hashString(`thread:${li.length}`)),
    X = 13;
  if (!H) return;
  const knots = li.map((x) => x.offsetTop + 13),
    svg = s('svg', { class: 'thread', width: 30, height: H, viewBox: `0 0 30 ${H}`, 'aria-hidden': 'true' });
  let d = `M${X} -6`,
    y0 = -6;
  const run = (y) => {
    const l = (y - y0) / 2.4,
      a = r.range(3, 7) * r.sign();
    d += ` C${X + a} ${y0 + l} ${X - a} ${y - l} ${X} ${y}`;
    y0 = y;
  };
  for (const y of knots) run(y);
  run(H + 4);
  svg.append(s('path', { d, class: 'thread-under' }), s('path', { d }), s('path', { d, class: 'thread-light' }));
  for (const y of knots) {
    const k = r.range(0.92, 1.1),
      t = r.range(-14, 14);
    svg.append(
      s(
        'g',
        { transform: `translate(${X} ${y}) rotate(${t}) scale(${k})` },
        ['M0 0C-4 -8 -12 -8 -11 -2C-10 3 -4 2 0 0', 'M0 0C4 -8 12 -8 11 -2C10 3 4 2 0 0', 'M0 0C-2 5 -5 8 -8 11', 'M0 0C2 5 4 9 8 12'].map(
          (p) => [s('path', { d: p }), s('path', { d: p, class: 'thread-light' })],
        ),
        s('ellipse', { cx: 0, cy: 0, rx: 2.6, ry: 2.2 }),
      ),
    );
  }
  ul.prepend(svg);
}

function fortune(ctx, { fortune: f }) {
  const jp = /[\u3400-\u9fff]/.test(f.rank || '') ? f.rank.match(/[\u3400-\u9fff]+/)[0] : null,
    rank = (f.rank || '').replace(/[\u3400-\u9fff（）()]+/g, '').trim();
  return [
    h('p', { class: 'leaf-no' }, 'Today’s fortune, ', ja(FORTUNE.word.text, FORTUNE.word.reading)),
    h(
      'h3',
      { class: 'title leaf-title' },
      jp ? h('span', { class: 'ja', lang: 'ja', text: `${jp} ` }) : null,
      cap(rank || (jp ? '' : 'Your fortune')) || '',
    ),
    h('p', { class: 'leaf-story', text: f.text || '' }),
    h('p', { class: 'leaf-foot', text: `${long(ctx.clock.now())}. The box holds a new one tomorrow.` }),
  ];
}

function vow(ctx) {
  const all = ctx.eggs.found.size >= CATALOG.length,
    left = CATALOG.length - ctx.eggs.found.size;
  if (!all)
    return [
      h('p', { class: 'leaf-no', text: 'The last page' }),
      h('p', {
        class: 'leaf-riddle',
        text: 'Pilgrims who have been to every temple on the road are given one more stamp. This is the place for yours.',
      }),
      h('p', { class: 'leaf-foot', text: `${cap(some(left, 'page'))} before this one ${left === 1 ? 'is' : 'are'} still white.` }),
    ];
  return [
    h('p', { class: 'leaf-no', text: 'The last page' }),
    h('h3', { class: 'title leaf-title', text: 'The Vow Fulfilled' }),
    h('p', { class: 'leaf-name' }, ja(VOW.text, VOW.reading), `, ${VOW.meaning}`),
    h('p', {
      class: 'leaf-story',
      text: `${cap(some(CATALOG.length, 'door'))} in one small globe, and you have been through every one. Thank you for looking so closely.`,
    }),
  ];
}
