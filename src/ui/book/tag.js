import { h } from '../dom.js';
import { hides } from './leather.js';
import { burnIn, leatherPatch, markOf, seedOf } from './burn.js';
import './tag.css';

// The moment a secret is found: a small piece of leather on a lace comes in from the edge of the page, takes the brand, and is gone again. A tap on it opens
// its page in the Brand Book. It says nothing by itself: ctx.say tells what was found, and whoever listens to the page hears that.
//
//   tag(ctx, id, touch)     one after the other when several are found at once. touch(): the iron comes down
const CSS = 84,
  MARGIN = 0.2;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let line = Promise.resolve(),
  waiting = 0;

export function tag(ctx, id, touch) {
  if (waiting > 2) return touch?.(); // a downpour: the book has them all
  waiting++;
  line = line
    .then(() => show(ctx, id, touch))
    .catch((e) => console.error('[book] tag', e))
    .finally(() => waiting--);
  return line;
}
async function show(ctx, id, touch) {
  const S = Math.round(CSS * Math.min(2, devicePixelRatio || 1)),
    mark = markOf(ctx, id),
    seed = seedOf(ctx, id);
  hides();
  const patch = h('span', { class: 'tag-patch' }),
    el = h(
      'button',
      {
        class: 'brand-tag',
        type: 'button',
        tabindex: '-1',
        'aria-hidden': 'true',
        onclick: () => {
          gone = true;
          ctx.ui.open('book', { id });
        },
      },
      h('i', { class: 'tag-lace' }),
      patch,
    );
  let gone = false;
  const calm = ctx.calm;
  const put = async (state) => {
    const c = await leatherPatch(mark, S, { state, seed, margin: MARGIN });
    patch.querySelector(':scope > canvas:not(.burn-over)')?.remove();
    patch.prepend(c);
  };
  await put(calm ? 'found' : 'none');
  ctx.ui.root.append(el);
  el.getBoundingClientRect(); // so that it starts from outside
  el.classList.add('here');
  if (calm) touch?.();
  else {
    await pause(420);
    await burnIn(patch, { mark, S, css: CSS, seed, margin: MARGIN, smoky: 0.7, touch, cut: () => gone, base: () => put('found') });
  }
  for (let i = 0; i < 24 && !gone; i++) await pause(100);
  el.classList.remove('here');
  await pause(500);
  for (const c of el.querySelectorAll('canvas')) c.width = 0;
  el.remove();
}
