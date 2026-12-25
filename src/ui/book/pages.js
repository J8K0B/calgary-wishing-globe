import { h, s, bdi } from '../dom.js';
import { CATALOG } from '../../eggs/catalog.js';
import { initialOf, pathOf, readsOf, strokesOf, WEIGHT } from './brands.js';

// What is written in the Brand Book. Every secret has a picture, a brand and words; on a wide screen they share one page, on a phone they face each other.
// All words are text in the document. The pictures carry a description.
const ZONE = 'America/Edmonton';
const nice = (ms, o) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, ...o }).format(ms);
/** The day stays with its month. */
export const longDay = (ms) => nice(ms, { month: 'long', day: 'numeric', year: 'numeric' }).replace(' ', '\u00a0');
const shortDay = (ms) => nice(ms, { month: 'short', day: 'numeric', year: 'numeric' });
const some = (n, one, many = `${one}s`) => `${n === 1 ? 'one' : n} ${n === 1 ? one : many}`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const whenFound = (ctx, id) => ctx.eggs.when?.get(id) ?? ctx.clock.now();

/** The pages in order. */
export function listPages(ctx) {
  const f = ctx.memory.get('fortune'),
    out = [
      { kind: 'owner', key: 'owner' },
      { kind: 'legend', key: 'legend' },
    ];
  if (f && f.day === ctx.clock.dayKey() && f.text) out.push({ kind: 'fortune', key: 'fortune', fortune: f });
  for (const e of CATALOG) out.push({ kind: 'egg', key: e.id, id: e.id, e, found: ctx.eggs.found.has(e.id) });
  out.push({ kind: 'last', key: 'last', full: ctx.eggs.found.size >= CATALOG.length });
  return out;
}
/** What the pages are called where one can choose between them, and when they are announced. */
export const NAMES = { owner: 'First page', legend: 'How to read a brand', fortune: 'Today’s fortune', last: 'Last page' };

const letterOfOwner = (ctx) => initialOf(ctx.owner?.firstName) || 'C';
export const readsFor = (ctx, e) => readsOf(e, letterOfOwner(ctx));

/** The words of a page. small: there is only half a page for them. */
export function words(ctx, item, small = false) {
  return h('div', { class: 'leaf-words' }, { owner, legend, fortune, egg, last }[item.kind](ctx, item, small));
}

const SHORT = { stampede: 'Stampede', dome: 'The Dome', games: 'The Games', calgary: 'Calgary', globe: 'The Globe' };
function egg(ctx, { e, found }, small) {
  const all = CATALOG.filter((x) => x.group === e.group),
    no = h('p', { class: 'leaf-no', text: `${SHORT[e.group]}, ${all.indexOf(e) + 1} of ${all.length}` });
  if (!found) return [no, h('p', { class: 'leaf-riddle', text: e.riddle }), h('p', { class: 'leaf-foot', text: 'Not found yet.' })];
  return [
    no,
    h('h3', { class: 'title leaf-title', id: `leaf-${e.id}`, text: e.title }),
    h('p', { class: 'leaf-reads' }, h('span', { class: 'vh', text: 'The brand reads ' }), readsFor(ctx, e)),
    h('p', { class: 'leaf-story', text: e.story }),
    h('p', { class: 'leaf-day hand', text: (small ? shortDay : longDay)(whenFound(ctx, e.id)) }),
  ];
}

const REWARDS = [
  { id: 'pin', days: 2, name: 'a pin' },
  { id: 'mitts', days: 3, name: 'red mitts' },
  { id: 'leather', days: 5, name: 'a new hide for the base' },
  { id: 'stub', days: 7, name: 'a golden ticket stub' },
  { id: 'buckle', days: 10, name: 'a trophy buckle' },
  { id: 'fireworks', days: 14, name: 'fireworks' },
];
/** What days in a row have brought, from ctx.memory 'rewards': a list of ids (or of { id }), or an object with ids as keys. */
export function earned(ctx) {
  const m = ctx.memory.get('rewards'),
    ids = new Set(
      (Array.isArray(m) ? m : Object.keys(m || {}).filter((k) => m[k])).map((x) => (typeof x === 'object' ? x?.id : x)).map(String),
    );
  return REWARDS.filter((g) => ids.has(g.id) || ids.has(String(g.days)));
}
function owner(ctx, item, small) {
  const o = ctx.owner || {},
    mine = o.mine !== false,
    v = ctx.visits || {},
    n = mine ? ctx.eggs.found.size : (o.brandCount ?? 0),
    row = (k, d) => h('div', {}, h('dt', { text: k }), h('dd', { text: d })),
    since = o.since ? new Date(o.since) : null,
    gifts = mine ? earned(ctx) : [];
  const out = [
    h('h3', { class: 'leaf-no', id: 'leaf-owner', text: mine ? 'The tally so far' : 'You are looking into this book' }),
    h(
      'dl',
      { class: 'leaf-list' },
      row('Brands', `${n} of ${CATALOG.length}`),
      since && !Number.isNaN(+since) ? row('Since', (small ? shortDay : longDay)(+since)) : null,
      mine && v.count ? row('Visits', String(v.count)) : null,
      mine && v.streak > 1 ? row('In a row', `${v.streak} days`) : null,
    ),
  ];
  if (!mine) {
    const here = ctx.eggs.found.size;
    out.push(
      h('p', {
        class: 'leaf-foot',
        text: here
          ? `What you have found yourself today, ${some(here, 'secret')}, is branded on the pages that follow until you leave.`
          : 'Secrets you find while you look around are branded on the pages that follow until you leave.',
      }),
    );
    return out;
  }
  if (gifts.length) out.push(h('p', { class: 'leaf-foot', text: `For coming back: ${gifts.map((g) => g.name).join(', ')}.` }));
  out.push(
    h('p', {
      class: 'leaf-foot',
      text: ctx.visitor?.guest
        ? 'You are a guest, so this book is forgotten when the tab is closed.'
        : n === 0
          ? 'Forty-two secrets are hidden in the globe. Each one leaves its brand in here.'
          : n >= CATALOG.length
            ? 'That is all of them. Have a look at the last page.'
            : 'A page without a brand has a riddle on it.',
    }),
  );
  return out;
}
/** The plate at the front, with the owner's name. */
export const plate = (ctx) =>
  h(
    'div',
    { class: 'leaf-plate' },
    h('span', { class: 'plate-line', text: ctx.owner?.mine === false ? 'This is the brand book of' : 'This brand book belongs to' }),
    h('span', { class: 'plate-name hand' }, bdi(ctx.owner?.firstName || 'you')),
    s(
      'svg',
      { class: 'plate-mark', viewBox: '-52 -52 104 104', 'aria-hidden': 'true' },
      s('path', { d: pathOf(strokesOf('one-line')), 'stroke-width': WEIGHT }),
    ),
    h('span', { class: 'plate-line', text: 'Calgary, Alberta' }),
  );

const SIGNS = [
  ['Lazy', 'It lies down.', 'red-light'],
  ['Rocking', 'On a curve.', 'c-of-red'],
  ['Flying', 'It has wings.', 'night-herd'],
  ['Tumbling', 'It is falling.', 'eight-seconds'],
  ['Walking', 'It has feet.', 'magpie'],
  ['Bar', 'A straight line.', 'spring-of-89'],
  ['Box', 'Four walls.', 'glass-floor'],
  ['Rafter', 'A roof over it.', 'under-the-roof'],
];
export const sign = (strokes, size = 40, glyph = null) => {
  const el = s(
    'svg',
    { class: 'sign', viewBox: '-52 -52 104 104', width: size, height: size, 'aria-hidden': 'true' },
    s('path', { d: pathOf(strokes), 'stroke-width': WEIGHT }),
  );
  if (glyph) {
    const [x, y, high, turn = 0, lean = 0] = glyph.seat,
      t = s('text', { class: 'sign-letter', transform: `translate(${x} ${y}) rotate(${turn}) skewX(${(-Math.atan(lean) * 180) / Math.PI})`, y: high * 0.46, 'font-size': high * 1.3 }); // prettier-ignore
    t.textContent = glyph.ch;
    el.append(t);
  }
  return el;
};
/** The list of signs. On a phone the first few stand under the title, and the others on the page beside it, which can be scrolled when the letters are large. */
export const firstSigns = (ctx) => (ctx.ui.root.hasAttribute('data-large') ? 0 : 3);
export const signs = (from = 0, to = SIGNS.length) =>
  h(
    'dl',
    { class: 'leaf-signs' },
    SIGNS.slice(from, to).map(([name, text, id]) =>
      h('div', {}, h('dt', {}, sign(strokesOf(id)), h('b', { text: name })), h('dd', { text })),
    ),
  );
function legend(ctx, item, small) {
  return [
    h('h3', { class: small ? 'vh' : 'title leaf-title', id: 'leaf-legend', text: 'How to read a brand' }),
    small
      ? null
      : h('p', {
          class: 'leaf-story',
          text: 'Every ranch has its mark, and every mark can be read aloud. From the left, from the top, and from the outside in.',
        }),
    signs(small ? firstSigns(ctx) : 0),
  ];
}
function fortune(ctx, { fortune: f }) {
  return [
    h('p', { class: 'leaf-no', text: 'From the midway' }),
    h('h3', { class: 'title leaf-title', id: 'leaf-fortune', text: 'Today’s fortune' }),
    f.rank ? h('p', { class: 'leaf-rank', text: cap(String(f.rank)) }) : null,
    h('p', { class: 'leaf-story', text: f.text }),
    h('p', { class: 'leaf-foot', text: 'There is a new one tomorrow.' }),
  ];
}
export const lastTitle = (ctx) => ctx.eggs.own?.reads ?? 'A Brand of Your Own';
/** The hide has a page for itself, these words stand beside it. On a phone their title is over there too. */
function last(ctx, { full }, small) {
  const left = CATALOG.length - ctx.eggs.found.size;
  if (!full)
    return [
      h('h3', { class: 'leaf-no', id: 'leaf-last', text: 'The last page' }),
      h('p', { class: 'leaf-riddle', text: 'This hide is kept for a brand of your own.' }),
      h('p', {
        class: 'leaf-foot',
        text: `${cap(some(left, 'page'))} before this one ${left === 1 ? 'is' : 'are'} still waiting for the iron.`,
      }),
    ];
  return [
    h('h3', { class: small ? 'vh' : 'title leaf-title', id: 'leaf-last', text: lastTitle(ctx) }),
    h('p', {
      class: 'leaf-story',
      text: ctx.eggs.own
        ? 'This one is yours. It goes on every card you send.'
        : `Forty-two secrets, and you have found every one. ${small ? '' : 'Thank you for looking so closely. '}Now pick your iron.`,
    }),
  ];
}

/** One sentence for the picture of a page. */
export function describe(ctx, item) {
  if (item.kind !== 'egg') return '';
  const reads = readsFor(ctx, item.e);
  return item.found
    ? `A small print of ${ABOUT[item.id] || item.e.title}. Beside it, burned into leather, the brand ${reads}.`
    : 'An empty place for a picture, and a piece of leather with a brand sketched on it in chalk.';
}
/** What the prints show. */
export const ABOUT = {
  'white-hat': 'a great white hat with the sun behind it',
  pancakes: 'a pancake in the air over a tall stack of others',
  'half-mile': 'a chuckwagon behind two galloping horses',
  'eight-seconds': 'a rider on a bucking horse in front of the sun, and a number eight',
  'midway-wheel': 'a big wheel at night',
  'fancy-roper': 'a roper who has caught a snowstorm in his loop',
  'elbow-camp': 'two rivers that meet, and three plain tipis beside them',
  'night-herd': 'horses that run through the clouds at night',
  'under-the-roof': 'the ice and the seats under one hanging roof',
  'c-of-red': 'a crowd in red with its arms up, and a burning C above it',
  'red-light': 'a red light over a goal, and the puck in the net',
  'the-hound': 'a white dog on the stairs, whose tongue reaches three steps down',
  'spring-of-89': 'a banner with the number eighty-nine under the roof, and a tall cup',
  moustache: 'a very large moustache in an oval frame',
  'high-water': 'rows of seats, the lower ones under water',
  'sun-in-the-saddle': 'the evening sun, exactly in the dip of the roof',
  'second-life': 'the Dome with flags, stars and a heart over it',
  'hidy-and-howdy': 'two white bears in hats, waving',
  'tower-flame': 'a flame on top of the Calgary Tower',
  'four-from-jamaica': 'a bobsled with four people in a curve of ice',
  'the-eagle': 'a ski jumper with thick glasses, high in the air',
  'figure-eight': 'a skate and the eight it has cut into the ice',
  'your-brick': 'a wall of bricks, and one of them has a name on it',
  'eighty-eight': 'a runner with a torch in front of a large eighty-eight',
  'snow-with-ears': 'a white jackrabbit in the snow',
  magpie: 'a magpie with a sandwich',
  chinook: 'an arch of cloud over the mountains and a bright sky below it',
  'three-sisters': 'three peaks, from the smallest to the tallest',
  'glass-floor': 'two boots on glass, and the streets far below',
  'bow-trout': 'a trout under a hole in the ice',
  'coast-line': 'a large dinosaur on a beach, beside a sign that says sold',
  aurora: 'northern lights over the mountains',
  'first-sunrise': 'mountains in pink light, and the city still in the dark',
  'ride-the-wind': 'a train that runs past two windmills',
  'globe-in-globe': 'a snow globe with a snow globe in it, and one in that',
  'makers-mark': 'an anvil and a hammer',
  breath: 'a finger that draws a smile on a fogged window',
  windshield: 'a windshield with a star in it, and the road beyond',
  'say-the-word': 'somebody with both arms in the air and a very loud word',
  'bull-on-the-buckle': 'a bull on a belt buckle, with steam from his nose',
  'one-line': 'the roof of the Dome, drawn in one line by a finger',
  'names-in-the-hat': 'a white hat, tickets that fly into it, and a clock at midnight',
};
