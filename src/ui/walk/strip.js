import { byId } from '../../eggs/catalog.js';
import { h } from '../dom.js';
import { icon } from '../icons.js';

// What a guided walk looks like: a long ticket in the place of the toolbar, with the words for this stop, its brand, and on the stub the keys; and
// while somebody looks around by themselves, a small sheet that leads back.
//   on: { back, hold, next, roam, resume, away }
export function createStrip(ctx, on) {
  const key = (name, label, act, id = name) =>
      h('button', { class: `walk-key walk-${id}`, type: 'button', 'aria-label': label, onclick: act }, icon(name, 28)),
    before = key('next', 'Back to the last stop', on.back, 'back'),
    after = key('next', 'On to the next stop', on.next),
    title = h('h2', { class: 'title' }),
    text = h('p', { class: 'walk-text' }),
    count = h('span', { class: 'walk-count' }),
    wait = key('pause', 'Pause', on.hold, 'hold'),
    el = h(
      'section',
      { class: 'walk paper', 'data-edge': 't r b l', 'aria-label': 'Guided walk', hidden: true },
      h('div', { class: 'walk-words' }, title, text),
      h(
        'div',
        { class: 'walk-keys' },
        before,
        wait,
        after,
        count,
        h('button', { class: 'btn walk-roam', type: 'button', onclick: on.roam }, 'Look around'),
      ),
    ),
    lead = h('button', { class: 'walk-lead', type: 'button', onclick: on.resume }),
    pill = h(
      'section',
      { class: 'walk-pill paper', 'data-edge': 'r l', 'aria-label': 'Guided walk', hidden: true },
      lead,
      h('button', { class: 'walk-away', type: 'button', 'aria-label': 'Put the walk away', onclick: on.away }, icon('close', 20)),
    ),
    shell = ctx.ui.root.querySelector('.shell');
  shell.append(el, pill);
  let brand = null;

  return {
    el,
    /** One stop, `nr` of `of`. `known`: its brand is in the book already. The music box is no secret and has no brand. Returns how many words there are. */
    show(stop, { nr, of, known } = {}) {
      const id = stop.brand ?? stop.id,
        secret = byId[id],
        name = stop.title ?? secret.title,
        words = stop.say ?? secret.story,
        size = Math.round(64 * Math.min(3, devicePixelRatio || 1)),
        place = secret ? `${nr} of ${of}` : '';
      title.textContent = name;
      text.textContent = words;
      count.textContent = place;
      brand?.remove();
      brand = null;
      el.classList.toggle('plain', !secret);
      if (secret) {
        brand = h('canvas', { class: `walk-brand${known ? ' down' : ''}`, width: size, height: size, 'aria-hidden': 'true' });
        title.before(brand);
        ctx.eggs.brand(id, brand.getContext('2d'), size)?.catch?.(() => {});
      }
      ctx.ui.announce(`${place && `${place}. `}${name}. ${words}`, 'walk');
      el.hidden = false;
      pill.hidden = true;
      return words.split(/\s+/).length;
    },
    press() {
      if (!brand?.classList.contains('down')) brand?.classList.add('down', 'press');
    },
    /** Waiting, or going on by itself. */
    waits(yes) {
      wait.replaceChildren(icon(yes ? 'play' : 'pause', 28));
      wait.setAttribute('aria-label', yes ? 'Go on' : 'Pause');
    },
    /** The small sheet: what it says, or nothing. */
    offer(label) {
      el.hidden = true;
      pill.hidden = !label;
      if (label) lead.replaceChildren(icon('play', 24), h('span', { text: label }));
    },
    /** Out of the way while a ballot flies into the hat, and at midnight. */
    rest(yes) {
      for (const e of [el, pill]) e.classList.toggle('rests', yes);
    },
    focus: () => (el.hidden ? lead : wait).focus({ preventScroll: true }),
  };
}
