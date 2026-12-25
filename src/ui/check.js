import { h, s } from './dom.js';
import { icon } from './icons.js';
import './check.css';

// The hat check. At a dance one hands in one's hat and gets a tag for it; this one is for the globe. Three words on it open the globe on another device.

/** The cord through the eyelet: straight up to its nail, or, where the tag lies on a sheet, thrown aside. */
const cord = (hanging) =>
  s(
    'svg',
    { class: 'check-cord', viewBox: '0 0 60 40', width: 60, height: 40, 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { class: 'eyelet', cx: 30, cy: 21, r: 7.4 }),
    s('path', { class: 'shine', d: 'M24.6 16.4A7.4 7.400 0 0 1 32.600 14.100' }),
    (hanging
      ? ['M31.5 -90C31.5 -50 31 -20 31 1', 'M29.500 -90C29 -40 28.500 -8 29.500 22']
      : ['M31 1C33 -8 42 -13 51 -10C60 -7 60 2 53 3', 'M29.500 22C27 8 34 -4 46 -5C56 -6 66 2 60 8']
    ).flatMap((d) => [s('path', { class: 'cord', d }), s('path', { class: 'twist', d })]),
  );

/** The tag itself. Its words are text: they can be selected, and are read out one after the other. */
export function checkTag(words, { hanging = false } = {}) {
  return h(
    'span',
    { class: `check-tag paper${hanging ? ' hanging' : ''}`, 'data-edge': 'b', translate: 'no' },
    cord(hanging),
    h('span', { class: 'kicker', 'aria-hidden': 'true', text: 'Hat check' }),
    h(
      'span',
      { class: 'check-words' },
      words.flatMap((w, i) => [i ? ' ' : null, h('span', { text: w })]),
    ),
    h('span', { class: 'check-foot', 'aria-hidden': 'true', text: 'Keep this stub' }),
  );
}

export const codeWords = (code) =>
  String(code || '')
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean);

/** Copy text, and say so on the button that was pressed. */
export async function copy(text, button) {
  let ok = false;
  try {
    ok = await (await import('../share/send.js')).copy(text);
  } catch {
    /* the words can still be selected */
  }
  const label = button.querySelector('[data-label]');
  label.textContent = ok ? 'Copied' : 'Select and copy the words';
  clearTimeout(label.timer);
  label.timer = setTimeout(() => {
    label.textContent = label.dataset.label;
  }, 2600);
  return ok;
}

const where = (ctx) => (ctx.store?.kind === 'api' ? 'on any phone or computer' : 'again in this browser');

/** The tag, what it is for, and a button that copies its words, for a slip. */
export function checkBlock(ctx, code) {
  const words = codeWords(code);
  return h(
    'div',
    { class: 'check' },
    checkTag(words),
    h(
      'div',
      {},
      h('p', {
        class: 'small',
        text: `These three words open this globe ${where(ctx)}. Nobody can look them up for you, so write them down.`,
      }),
      h(
        'button',
        { class: 'btn small', type: 'button', onclick: (e) => copy(words.join('-'), e.currentTarget) },
        icon('copy', 22),
        h('span', { 'data-label': 'Copy the words', text: 'Copy the words' }),
      ),
    ),
  );
}

/** Once, for a new visitor: the tag comes down on its cord, swings itself to rest, and goes up again when touched or after a while. */
export function hangCheck(ctx, shell, slips, code) {
  const words = codeWords(code);
  if (words.length < 2) return;
  slips.define('check', {
    title: 'Your hat check',
    build(el) {
      el.append(checkBlock(ctx, code), h('p', { class: 'small faint', text: 'You will find it again under More, Settings.' }));
    },
  });
  const el = h(
    'button',
    {
      class: 'hung',
      type: 'button',
      'aria-label': `Your hat check, to keep. Its words: ${words.join(', ')}.`,
      onclick: () => {
        slips.open('check');
        up();
      },
    },
    checkTag(words, { hanging: true }),
  );
  const up = () => {
    if (el.classList.contains('up')) return;
    el.classList.add('up');
    el.inert = true;
    setTimeout(() => el.remove(), 900);
  };
  shell.append(el);
  ctx.audio.play('ticket.drop', { gain: 0.35 });
  ctx.say(`Here is your hat check. Its three words open this globe ${where(ctx)}. Touch it to keep them.`, { kind: 'note', alone: true }); // the tag makes way for a slip, and so do its words
  setTimeout(up, 75000);
  return up;
}
