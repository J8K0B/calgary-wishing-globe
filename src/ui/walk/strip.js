import { byId } from '../../eggs/catalog.js';
import { h, ja, kern, voices } from '../dom.js';
import { icon } from '../icons.js';

// What a guided walk looks like: a strip of paper in the place of the toolbar, with the words for this stop, its red stamp and the keys; and
// while somebody looks around by themselves, a small sheet that leads back.
//   on: { back, hold, next, roam, resume, away }
export function createStrip(ctx, on) {
  const key = (name, label, act, id = name) =>
      h('button', { class: `walk-key walk-${id}`, type: 'button', 'aria-label': label, onclick: act }, icon(name, 28)),
    before = key('next', 'Back to the last stop', on.back, 'back'),
    after = key('next', 'On to the next stop', on.next),
    title = h('h2', { class: 'title' }),
    jp = h('p', { class: 'walk-jp' }),
    text = h('p', { class: 'walk-text' }),
    count = h('span', { class: 'walk-count' }),
    wait = key('pause', 'Pause', on.hold, 'hold'),
    el = h(
      'section',
      { class: 'walk paper', 'data-edge': 't r b l', 'aria-label': 'Guided walk', hidden: true },
      h('div', { class: 'walk-words' }, title, jp, text),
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
      { class: 'walk-pill paper', 'data-edge': 't r b l', 'aria-label': 'Guided walk', hidden: true },
      lead,
      h('button', { class: 'walk-away', type: 'button', 'aria-label': 'Put the walk away', onclick: on.away }, icon('close', 20)),
    ),
    shell = ctx.ui.root.querySelector('.shell');
  shell.append(el, pill);
  let seal = null;

  return {
    el,
    /** One stop. `nr` of `of`; `known`: its stamp is in the book already. A stop that is no secret brings its own title, and has neither. */
    show(stop, { nr, of, known } = {}) {
      const { id, say } = stop,
        secret = byId[id],
        e = secret ?? stop,
        words = say ?? e.story,
        dpr = Math.min(3, devicePixelRatio || 1),
        size = Math.round(64 * dpr);
      title.replaceChildren(...voices(e.title));
      kern(title);
      jp.replaceChildren(...ja(e.jp, e.reading));
      text.replaceChildren(...voices(words));
      const place = secret ? `${nr} of ${of}` : '';
      count.textContent = place;
      seal?.remove();
      seal = null;
      if (secret) {
        seal = h('canvas', { class: `walk-seal${known ? ' down' : ''}`, width: size, height: size, 'aria-hidden': 'true' });
        title.before(seal);
        ctx.eggs.seal?.(id, seal.getContext('2d'), size)?.catch?.(() => {});
      }
      ctx.ui.announce(`${place && `${place}. `}${e.title}, ${e.reading}. ${words}`, 'walk');
      el.hidden = false;
      pill.hidden = true;
      return words.split(/\s+/).length;
    },
    stamp() {
      if (!seal?.classList.contains('down')) seal?.classList.add('down', 'press');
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
    /** Out of the way while a wish is hung or the year is handed over: nobody skips that. */
    rest(yes) {
      pill.classList.toggle('rests', yes);
      before.disabled = after.disabled = yes;
    },
    focus: () => (el.hidden ? lead : wait).focus({ preventScroll: true }),
  };
}
